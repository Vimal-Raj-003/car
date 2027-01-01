use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    routing::{delete, get, patch, post},
    Json, Router,
};
use chrono::{DateTime, Utc};
use deadpool_postgres::{Config, Pool, Runtime};
use hmac::{Hmac, Mac};
use rand::Rng;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::env;
use std::sync::Arc;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use tokio::time::{sleep, Duration};
use tokio_postgres::NoTls;

type HmacSha256 = Hmac<Sha256>;

#[derive(Clone)]
struct AppState {
    pool: Pool,
    jwt_secret: String,
    wa_host: String,
    wa_port: u16,
    wa_key: String,
}

#[derive(Serialize)]
struct ApiError {
    error: String,
}

fn err_resp(status: StatusCode, msg: impl Into<String>) -> (StatusCode, Json<ApiError>) {
    (status, Json(ApiError { error: msg.into() }))
}

fn hash_password(password: &str, salt: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(format!("smiledrive-salt:{}:{}", salt, password).as_bytes());
    format!("{}:{}", salt, hex::encode(hasher.finalize()))
}

fn verify_password(password: &str, stored: &str) -> bool {
    let parts: Vec<&str> = stored.splitn(2, ':').collect();
    if parts.len() != 2 {
        return false;
    }
    hash_password(password, parts[0]) == stored
}

fn make_salt() -> String {
    let bytes: [u8; 12] = rand::thread_rng().gen();
    hex::encode(bytes)
}

fn sign_token(secret: &str, user_id: i64, email: &str, role: &str) -> String {
    let exp = Utc::now().timestamp() + 60 * 60 * 24 * 14; // 14 days
    let payload = format!("{}|{}|{}|{}", user_id, email, role, exp);
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes()).expect("HMAC key");
    mac.update(payload.as_bytes());
    let sig = hex::encode(mac.finalize().into_bytes());
    format!("{}|{}", payload, sig)
}

struct AuthClaims {
    user_id: i64,
    email: String,
    role: String,
}

fn parse_auth(headers: &HeaderMap, secret: &str) -> Option<AuthClaims> {
    let raw = headers.get("authorization")?.to_str().ok()?;
    let token = raw.strip_prefix("Bearer ")?.trim();
    let parts: Vec<&str> = token.split('|').collect();
    if parts.len() != 5 {
        return None;
    }
    let payload = format!("{}|{}|{}|{}", parts[0], parts[1], parts[2], parts[3]);
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes()).ok()?;
    mac.update(payload.as_bytes());
    let expected = hex::encode(mac.finalize().into_bytes());
    if expected != parts[4] {
        return None;
    }
    let exp: i64 = parts[3].parse().ok()?;
    if Utc::now().timestamp() > exp {
        return None;
    }
    Some(AuthClaims {
        user_id: parts[0].parse().ok()?,
        email: parts[1].to_string(),
        role: parts[2].to_string(),
    })
}

fn require_admin(headers: &HeaderMap, state: &AppState) -> Result<AuthClaims, (StatusCode, Json<ApiError>)> {
    let claims = parse_auth(headers, &state.jwt_secret)
        .ok_or_else(|| err_resp(StatusCode::UNAUTHORIZED, "Please sign in as Super Admin"))?;
    if claims.role != "superadmin" {
        return Err(err_resp(StatusCode::FORBIDDEN, "Super Admin access required"));
    }
    Ok(claims)
}

async fn init_db(pool: &Pool) {
    let client = pool.get().await.expect("PG connection for init");
    client
        .batch_execute(
            "
            CREATE TABLE IF NOT EXISTS users (
                id BIGSERIAL PRIMARY KEY,
                email TEXT UNIQUE NOT NULL,
                name TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'customer',
                car_model TEXT NOT NULL DEFAULT 'Not specified',
                whatsapp TEXT NOT NULL DEFAULT '',
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                last_login_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            ALTER TABLE users ADD COLUMN IF NOT EXISTS whatsapp TEXT NOT NULL DEFAULT '';

            CREATE TABLE IF NOT EXISTS products (
                id BIGSERIAL PRIMARY KEY,
                slug TEXT UNIQUE NOT NULL,
                name TEXT NOT NULL,
                price_inr INTEGER NOT NULL,
                color TEXT NOT NULL,
                description TEXT NOT NULL,
                image_url TEXT NOT NULL,
                is_core BOOLEAN NOT NULL DEFAULT FALSE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE TABLE IF NOT EXISTS api_keys (
                id BIGSERIAL PRIMARY KEY,
                name TEXT NOT NULL,
                key_prefix TEXT NOT NULL,
                key_hash TEXT UNIQUE NOT NULL,
                scopes TEXT NOT NULL DEFAULT 'Full Access (Read & Write)',
                status TEXT NOT NULL DEFAULT 'Active',
                last_used_at TIMESTAMPTZ,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE TABLE IF NOT EXISTS otp_verifications (
                id BIGSERIAL PRIMARY KEY,
                phone TEXT NOT NULL,
                full_name TEXT NOT NULL,
                code TEXT NOT NULL,
                attempts INTEGER NOT NULL DEFAULT 0,
                verified BOOLEAN NOT NULL DEFAULT FALSE,
                expires_at TIMESTAMPTZ NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS idx_otp_phone_created ON otp_verifications (phone, created_at DESC);

            CREATE TABLE IF NOT EXISTS orders (
                id BIGSERIAL PRIMARY KEY,
                order_code TEXT UNIQUE NOT NULL,
                user_email TEXT NOT NULL DEFAULT '',
                customer_name TEXT NOT NULL,
                car_model TEXT NOT NULL DEFAULT '',
                product_name TEXT NOT NULL,
                qty INTEGER NOT NULL DEFAULT 1,
                channel TEXT NOT NULL DEFAULT 'Website Direct',
                amount_inr INTEGER NOT NULL,
                payment_status TEXT NOT NULL DEFAULT 'Paid',
                payment_method TEXT NOT NULL DEFAULT 'UPI (Razorpay)',
                order_status TEXT NOT NULL DEFAULT 'Processing',
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE TABLE IF NOT EXISTS chat_logs (
                id BIGSERIAL PRIMARY KEY,
                topic TEXT NOT NULL DEFAULT 'General',
                question TEXT NOT NULL,
                answer TEXT NOT NULL DEFAULT 'Answered by SMILEDRIVE AI',
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE TABLE IF NOT EXISTS site_stats (
                id INTEGER PRIMARY KEY,
                visitors_count BIGINT NOT NULL DEFAULT 0
            );
            INSERT INTO site_stats (id, visitors_count) VALUES (1, 0) ON CONFLICT (id) DO NOTHING;
            ",
        )
        .await
        .expect("Failed to create Postgres tables");

    // Seed Super Admin (admin@smiledrive.in / SmileDrive@2026)
    let admin_email = env::var("ADMIN_EMAIL").unwrap_or_else(|_| "admin@smiledrive.in".to_string());
    let admin_pass = env::var("ADMIN_PASSWORD").unwrap_or_else(|_| "SmileDrive@2026".to_string());
    let exists: i64 = client
        .query_one("SELECT COUNT(*) FROM users WHERE email = $1", &[&admin_email])
        .await
        .unwrap()
        .get(0);
    if exists == 0 {
        let ph = hash_password(&admin_pass, &make_salt());
        client
            .execute(
                "INSERT INTO users (email, name, password_hash, role, car_model) VALUES ($1, $2, $3, 'superadmin', 'Admin')",
                &[&admin_email, &"Super Admin", &ph],
            )
            .await
            .expect("Seed superadmin");
    }

    // Seed 3 Core Products
    let core_products = [
        ("seat-tray", "SMILEDRIVE® Foldable Backseat Tray", 2849, "Matte Black", "20 KG load-tested ABS desk • 360° phone holder, cup slot & bottle ring", "assets/p1-bare-black-cutout.png"),
        ("pu-beige", "SMILEDRIVE® PU Leather Organizer", 1999, "Luxury Beige", "Wipe-clean quilted PU leather • Foldable tray & multi-storage pockets", "assets/p2-leather-beige-cutout.png"),
        ("pu-black", "SMILEDRIVE® PU Leather Organizer", 1999, "Classic Black", "Premium matte-black PU leather • Universal 2-rod headrest straps", "assets/p2-leather-black-cutout.png"),
    ];
    for (slug, name, price, color, desc, img) in core_products {
        client
            .execute(
                "INSERT INTO products (slug, name, price_inr, color, description, image_url, is_core)
                 VALUES ($1, $2, $3, $4, $5, $6, TRUE) ON CONFLICT (slug) DO NOTHING",
                &[&slug, &name, &price, &color, &desc, &img],
            )
            .await
            .ok();
    }
}

// --- DTOs ---
#[derive(Serialize)]
struct HealthResp {
    status: &'static str,
    engine: &'static str,
    database: &'static str,
}

#[derive(Deserialize)]
struct AuthReq {
    email: String,
    password: String,
    name: Option<String>,
    car_model: Option<String>,
}

#[derive(Serialize)]
struct UserDto {
    id: i64,
    email: String,
    name: String,
    role: String,
    car_model: String,
}

#[derive(Serialize)]
struct AuthResp {
    token: String,
    user: UserDto,
    message: String,
}

#[derive(Serialize)]
struct ProductDto {
    id: i64,
    slug: String,
    name: String,
    price: i32,
    color: String,
    desc: String,
    img: String,
    core: bool,
}

#[derive(Deserialize)]
struct CreateProductReq {
    name: String,
    price: i32,
    color: String,
    desc: String,
    img: Option<String>,
}

#[derive(Serialize)]
struct OrderDto {
    id: i64,
    order_code: String,
    date: String,
    customer: String,
    email: String,
    car: String,
    product: String,
    qty: i32,
    channel: String,
    amount: i32,
    payment: String,
    method: String,
    status: String,
}

#[derive(Deserialize)]
struct CreateOrderReq {
    customer: Option<String>,
    email: Option<String>,
    car: Option<String>,
    product: String,
    qty: Option<i32>,
    channel: Option<String>,
    amount: i32,
    method: Option<String>,
}

#[derive(Deserialize)]
struct UpdateOrderStatusReq {
    status: String,
}

#[derive(Serialize)]
struct CustomerDto {
    id: i64,
    name: String,
    email: String,
    car: String,
    role: String,
    logged_in: bool,
    orders: i64,
    spent: i64,
    last_active: String,
}

#[derive(Serialize)]
struct ChatLogDto {
    id: i64,
    topic: String,
    q: String,
    a: String,
    time: String,
}

#[derive(Deserialize)]
struct CreateChatReq {
    topic: Option<String>,
    q: String,
    a: Option<String>,
}

#[derive(Serialize)]
struct OverviewResp {
    visitors: i64,
    total_users: i64,
    total_products: i64,
    total_orders: i64,
    paid_orders: i64,
    total_revenue: i64,
    total_chats: i64,
}

// --- HANDLERS ---
async fn health(State(state): State<Arc<AppState>>) -> Result<Json<HealthResp>, (StatusCode, Json<ApiError>)> {
    let client = state.pool.get().await.map_err(|e| err_resp(StatusCode::SERVICE_UNAVAILABLE, e.to_string()))?;
    client.query_one("SELECT 1", &[]).await.map_err(|e| err_resp(StatusCode::SERVICE_UNAVAILABLE, e.to_string()))?;
    Ok(Json(HealthResp {
        status: "ok",
        engine: "rust-axum",
        database: "postgresql-16",
    }))
}

#[derive(Deserialize)]
struct WhatsappLoginReq {
    name: String,
    whatsapp: String,
}

async fn whatsapp_login(
    State(state): State<Arc<AppState>>,
    Json(req): Json<WhatsappLoginReq>,
) -> Result<Json<AuthResp>, (StatusCode, Json<ApiError>)> {
    let name = req.name.trim().to_string();
    let digits: String = req.whatsapp.chars().filter(|c| c.is_ascii_digit()).collect();
    if name.len() < 2 {
        return Err(err_resp(StatusCode::BAD_REQUEST, "Please enter your name"));
    }
    if digits.len() < 10 {
        return Err(err_resp(StatusCode::BAD_REQUEST, "Please enter a valid 10-digit WhatsApp number"));
    }
    let clean_wa = if digits.len() > 10 { format!("+{}", digits) } else { format!("+91{}", digits) };
    let synthetic_email = format!("{}@whatsapp.smiledrive.in", digits);
    let ph = hash_password(&digits, &make_salt());

    let client = state.pool.get().await.map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let row = client
        .query_one(
            "INSERT INTO users (email, name, password_hash, role, car_model, whatsapp)
             VALUES ($1, $2, $3, 'customer', 'Not checked yet', $4)
             ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, whatsapp = EXCLUDED.whatsapp, last_login_at = NOW()
             RETURNING id, email, name, role, car_model",
            &[&synthetic_email, &name, &ph, &clean_wa],
        )
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let user = UserDto {
        id: row.get(0),
        email: clean_wa.clone(),
        name: row.get(2),
        role: row.get(3),
        car_model: row.get(4),
    };
    let token = sign_token(&state.jwt_secret, user.id, &user.email, &user.role);
    Ok(Json(AuthResp {
        token,
        user,
        message: format!("Welcome, {}! Signed in with WhatsApp.", name),
    }))
}

async fn register_user(
    State(state): State<Arc<AppState>>,
    Json(req): Json<AuthReq>,
) -> Result<Json<AuthResp>, (StatusCode, Json<ApiError>)> {
    let email = req.email.trim().to_lowercase();
    let pass = req.password.trim();
    if email.is_empty() || !email.contains('@') {
        return Err(err_resp(StatusCode::BAD_REQUEST, "Please enter a valid email address"));
    }
    if pass.len() < 4 {
        return Err(err_resp(StatusCode::BAD_REQUEST, "Password must be at least 4 characters"));
    }
    let name = req
        .name
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| email.split('@').next().unwrap_or("Member").to_string());
    let car = req.car_model.unwrap_or_else(|| "Not checked yet".to_string());
    let ph = hash_password(pass, &make_salt());

    let client = state.pool.get().await.map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let row = client
        .query_one(
            "INSERT INTO users (email, name, password_hash, role, car_model)
             VALUES ($1, $2, $3, 'customer', $4)
             RETURNING id, email, name, role, car_model",
            &[&email, &name, &ph, &car],
        )
        .await
        .map_err(|_| err_resp(StatusCode::CONFLICT, "Account already exists. Please use Log In."))?;

    let user = UserDto {
        id: row.get(0),
        email: row.get(1),
        name: row.get(2),
        role: row.get(3),
        car_model: row.get(4),
    };
    let token = sign_token(&state.jwt_secret, user.id, &user.email, &user.role);
    Ok(Json(AuthResp {
        token,
        user,
        message: "Account created & signed in!".to_string(),
    }))
}

async fn login_user(
    State(state): State<Arc<AppState>>,
    Json(req): Json<AuthReq>,
) -> Result<Json<AuthResp>, (StatusCode, Json<ApiError>)> {
    let email = req.email.trim().to_lowercase();
    let pass = req.password.trim();
    if email.is_empty() || pass.is_empty() {
        return Err(err_resp(StatusCode::BAD_REQUEST, "Email and password are required"));
    }
    let client = state.pool.get().await.map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let opt = client
        .query_opt(
            "SELECT id, email, name, password_hash, role, car_model FROM users WHERE email = $1",
            &[&email],
        )
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let row = match opt {
        Some(r) => r,
        None => return Err(err_resp(StatusCode::UNAUTHORIZED, "Account not found. Click Sign Up to create one!")),
    };

    let stored_hash: String = row.get(3);
    if !verify_password(pass, &stored_hash) {
        return Err(err_resp(StatusCode::UNAUTHORIZED, "Incorrect password. Please try again."));
    }

    let uid: i64 = row.get(0);
    client.execute("UPDATE users SET last_login_at = NOW() WHERE id = $1", &[&uid]).await.ok();

    let user = UserDto {
        id: uid,
        email: row.get(1),
        name: row.get(2),
        role: row.get(4),
        car_model: row.get(5),
    };
    let token = sign_token(&state.jwt_secret, user.id, &user.email, &user.role);
    Ok(Json(AuthResp {
        token,
        user,
        message: "Signed in successfully!".to_string(),
    }))
}

async fn admin_login(
    State(state): State<Arc<AppState>>,
    Json(req): Json<AuthReq>,
) -> Result<Json<AuthResp>, (StatusCode, Json<ApiError>)> {
    let resp = login_user(State(state), Json(req)).await?;
    if resp.0.user.role != "superadmin" {
        return Err(err_resp(StatusCode::FORBIDDEN, "This account does not have Super Admin access"));
    }
    Ok(resp)
}

async fn auth_me(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<UserDto>, (StatusCode, Json<ApiError>)> {
    let claims = parse_auth(&headers, &state.jwt_secret)
        .ok_or_else(|| err_resp(StatusCode::UNAUTHORIZED, "Not signed in"))?;
    let client = state.pool.get().await.map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let row = client
        .query_one("SELECT id, email, name, role, car_model FROM users WHERE id = $1", &[&claims.user_id])
        .await
        .map_err(|_| err_resp(StatusCode::UNAUTHORIZED, "Session expired"))?;
    Ok(Json(UserDto {
        id: row.get(0),
        email: row.get(1),
        name: row.get(2),
        role: row.get(3),
        car_model: row.get(4),
    }))
}

async fn record_visit(State(state): State<Arc<AppState>>) -> Result<Json<serde_json::Value>, (StatusCode, Json<ApiError>)> {
    let client = state.pool.get().await.map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let row = client
        .query_one("UPDATE site_stats SET visitors_count = visitors_count + 1 WHERE id = 1 RETURNING visitors_count", &[])
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let count: i64 = row.get(0);
    Ok(Json(serde_json::json!({ "visitors": count })))
}

async fn list_products(State(state): State<Arc<AppState>>) -> Result<Json<Vec<ProductDto>>, (StatusCode, Json<ApiError>)> {
    let client = state.pool.get().await.map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let rows = client
        .query("SELECT id, slug, name, price_inr, color, description, image_url, is_core FROM products ORDER BY is_core DESC, id ASC", &[])
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let list = rows
        .into_iter()
        .map(|r| ProductDto {
            id: r.get(0),
            slug: r.get(1),
            name: r.get(2),
            price: r.get(3),
            color: r.get(4),
            desc: r.get(5),
            img: r.get(6),
            core: r.get(7),
        })
        .collect();
    Ok(Json(list))
}

async fn create_product(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(req): Json<CreateProductReq>,
) -> Result<Json<ProductDto>, (StatusCode, Json<ApiError>)> {
    require_admin(&headers, &state)?;
    let slug = format!("custom-{}", Utc::now().timestamp_millis());
    let img = req.img.filter(|s| !s.trim().is_empty()).unwrap_or_else(|| "assets/p1-studio-hd.png".to_string());
    let client = state.pool.get().await.map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let r = client
        .query_one(
            "INSERT INTO products (slug, name, price_inr, color, description, image_url, is_core)
             VALUES ($1, $2, $3, $4, $5, $6, FALSE)
             RETURNING id, slug, name, price_inr, color, description, image_url, is_core",
            &[&slug, &req.name.trim(), &req.price, &req.color.trim(), &req.desc.trim(), &img],
        )
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    Ok(Json(ProductDto {
        id: r.get(0),
        slug: r.get(1),
        name: r.get(2),
        price: r.get(3),
        color: r.get(4),
        desc: r.get(5),
        img: r.get(6),
        core: r.get(7),
    }))
}

async fn delete_product(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<ApiError>)> {
    require_admin(&headers, &state)?;
    let client = state.pool.get().await.map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    client
        .execute("DELETE FROM products WHERE id = $1 AND is_core = FALSE", &[&id])
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    Ok(Json(serde_json::json!({ "deleted": id })))
}

async fn list_orders(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Vec<OrderDto>>, (StatusCode, Json<ApiError>)> {
    require_admin(&headers, &state)?;
    let client = state.pool.get().await.map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let rows = client
        .query(
            "SELECT id, order_code, created_at, customer_name, user_email, car_model, product_name, qty, channel, amount_inr, payment_status, payment_method, order_status
             FROM orders ORDER BY created_at DESC LIMIT 100",
            &[],
        )
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let list = rows
        .into_iter()
        .map(|r| {
            let dt: DateTime<Utc> = r.get(2);
            OrderDto {
                id: r.get(0),
                order_code: r.get(1),
                date: dt.format("%d %b, %H:%M").to_string(),
                customer: r.get(3),
                email: r.get(4),
                car: r.get(5),
                product: r.get(6),
                qty: r.get(7),
                channel: r.get(8),
                amount: r.get(9),
                payment: r.get(10),
                method: r.get(11),
                status: r.get(12),
            }
        })
        .collect();
    Ok(Json(list))
}

async fn create_order(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(req): Json<CreateOrderReq>,
) -> Result<Json<OrderDto>, (StatusCode, Json<ApiError>)> {
    let auth = parse_auth(&headers, &state.jwt_secret);
    let email = req.email.or_else(|| auth.as_ref().map(|a| a.email.clone())).unwrap_or_default();
    let customer = req.customer.filter(|s| !s.trim().is_empty()).unwrap_or_else(|| {
        if !email.is_empty() { email.split('@').next().unwrap_or("Customer").to_string() } else { "Website Customer".to_string() }
    });
    let car = req.car.unwrap_or_default();
    let qty = req.qty.unwrap_or(1).max(1);
    let channel = req.channel.unwrap_or_else(|| "Website Direct".to_string());
    let method = req.method.unwrap_or_else(|| "UPI (Direct)".to_string());
    let code = format!("SD-{}", 1050 + (Utc::now().timestamp() % 8900));

    let client = state.pool.get().await.map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let r = client
        .query_one(
            "INSERT INTO orders (order_code, user_email, customer_name, car_model, product_name, qty, channel, amount_inr, payment_status, payment_method, order_status)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Paid', $9, 'Processing')
             RETURNING id, order_code, created_at, customer_name, user_email, car_model, product_name, qty, channel, amount_inr, payment_status, payment_method, order_status",
            &[&code, &email, &customer, &car, &req.product, &qty, &channel, &req.amount, &method],
        )
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let dt: DateTime<Utc> = r.get(2);
    Ok(Json(OrderDto {
        id: r.get(0),
        order_code: r.get(1),
        date: dt.format("%d %b, %H:%M").to_string(),
        customer: r.get(3),
        email: r.get(4),
        car: r.get(5),
        product: r.get(6),
        qty: r.get(7),
        channel: r.get(8),
        amount: r.get(9),
        payment: r.get(10),
        method: r.get(11),
        status: r.get(12),
    }))
}

async fn update_order_status(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(req): Json<UpdateOrderStatusReq>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<ApiError>)> {
    require_admin(&headers, &state)?;
    let client = state.pool.get().await.map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    client
        .execute("UPDATE orders SET order_status = $1 WHERE id = $2", &[&req.status, &id])
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    Ok(Json(serde_json::json!({ "id": id, "status": req.status })))
}

async fn list_customers(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Vec<CustomerDto>>, (StatusCode, Json<ApiError>)> {
    require_admin(&headers, &state)?;
    let client = state.pool.get().await.map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let rows = client
        .query(
            "SELECT u.id, u.name, u.email, u.car_model, u.role, u.last_login_at,
                    COALESCE(COUNT(o.id), 0) AS ord_cnt,
                    COALESCE(SUM(o.amount_inr), 0) AS spent
             FROM users u
             LEFT JOIN orders o ON LOWER(o.user_email) = LOWER(u.email)
             GROUP BY u.id
             ORDER BY u.last_login_at DESC LIMIT 100",
            &[],
        )
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let list = rows
        .into_iter()
        .map(|r| {
            let dt: DateTime<Utc> = r.get(5);
            CustomerDto {
                id: r.get(0),
                name: r.get(1),
                email: r.get(2),
                car: r.get(3),
                role: r.get(4),
                logged_in: true,
                orders: r.get(6),
                spent: r.get(7),
                last_active: dt.format("%d %b, %H:%M").to_string(),
            }
        })
        .collect();
    Ok(Json(list))
}

async fn list_chats(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Vec<ChatLogDto>>, (StatusCode, Json<ApiError>)> {
    require_admin(&headers, &state)?;
    let client = state.pool.get().await.map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let rows = client
        .query("SELECT id, topic, question, answer, created_at FROM chat_logs ORDER BY created_at DESC LIMIT 60", &[])
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let list = rows
        .into_iter()
        .map(|r| {
            let dt: DateTime<Utc> = r.get(4);
            ChatLogDto {
                id: r.get(0),
                topic: r.get(1),
                q: r.get(2),
                a: r.get(3),
                time: dt.format("%d %b, %H:%M").to_string(),
            }
        })
        .collect();
    Ok(Json(list))
}

async fn create_chat(
    State(state): State<Arc<AppState>>,
    Json(req): Json<CreateChatReq>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<ApiError>)> {
    let client = state.pool.get().await.map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let topic = req.topic.unwrap_or_else(|| "General".to_string());
    let ans = req.a.unwrap_or_else(|| "Answered by SMILEDRIVE AI".to_string());
    client
        .execute("INSERT INTO chat_logs (topic, question, answer) VALUES ($1, $2, $3)", &[&topic, &req.q, &ans])
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    Ok(Json(serde_json::json!({ "ok": true })))
}

async fn clear_chats(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<ApiError>)> {
    require_admin(&headers, &state)?;
    let client = state.pool.get().await.map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    client.execute("DELETE FROM chat_logs", &[]).await.ok();
    Ok(Json(serde_json::json!({ "cleared": true })))
}

async fn admin_overview(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<OverviewResp>, (StatusCode, Json<ApiError>)> {
    require_admin(&headers, &state)?;
    let client = state.pool.get().await.map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let visitors: i64 = client.query_one("SELECT visitors_count FROM site_stats WHERE id = 1", &[]).await.map(|r| r.get(0)).unwrap_or(0);
    let total_users: i64 = client.query_one("SELECT COUNT(*) FROM users", &[]).await.map(|r| r.get(0)).unwrap_or(0);
    let total_products: i64 = client.query_one("SELECT COUNT(*) FROM products", &[]).await.map(|r| r.get(0)).unwrap_or(0);
    let ord_row = client
        .query_one(
            "SELECT COUNT(*), COUNT(*) FILTER (WHERE payment_status = 'Paid'), COALESCE(SUM(amount_inr) FILTER (WHERE payment_status = 'Paid'), 0) FROM orders",
            &[],
        )
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let total_chats: i64 = client.query_one("SELECT COUNT(*) FROM chat_logs", &[]).await.map(|r| r.get(0)).unwrap_or(0);

    Ok(Json(OverviewResp {
        visitors,
        total_users,
        total_products,
        total_orders: ord_row.get(0),
        paid_orders: ord_row.get(1),
        total_revenue: ord_row.get(2),
        total_chats,
    }))
}

fn hash_api_key(raw: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(format!("smiledrive-apikey:{}", raw).as_bytes());
    hex::encode(hasher.finalize())
}

#[derive(Serialize)]
struct ApiKeyDto {
    id: i64,
    name: String,
    key_prefix: String,
    scopes: String,
    status: String,
    last_used: String,
    created_at: String,
}

#[derive(Deserialize)]
struct CreateApiKeyReq {
    name: String,
    scopes: Option<String>,
}

#[derive(Serialize)]
struct CreateApiKeyResp {
    key: ApiKeyDto,
    raw_key: String,
}

#[derive(Deserialize)]
struct ToggleApiKeyReq {
    status: String,
}

async fn list_api_keys(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Vec<ApiKeyDto>>, (StatusCode, Json<ApiError>)> {
    require_admin(&headers, &state)?;
    let client = state.pool.get().await.map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let rows = client
        .query(
            "SELECT id, name, key_prefix, scopes, status, last_used_at, created_at FROM api_keys ORDER BY id DESC",
            &[],
        )
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let items = rows
        .into_iter()
        .map(|r| {
            let last: Option<DateTime<Utc>> = r.get(5);
            let created: DateTime<Utc> = r.get(6);
            ApiKeyDto {
                id: r.get(0),
                name: r.get(1),
                key_prefix: r.get(2),
                scopes: r.get(3),
                status: r.get(4),
                last_used: last.map(|d| d.format("%d %b, %H:%M").to_string()).unwrap_or_else(|| "Never".to_string()),
                created_at: created.format("%d %b %Y, %H:%M").to_string(),
            }
        })
        .collect();
    Ok(Json(items))
}

async fn create_api_key(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(req): Json<CreateApiKeyReq>,
) -> Result<Json<CreateApiKeyResp>, (StatusCode, Json<ApiError>)> {
    require_admin(&headers, &state)?;
    let name = req.name.trim();
    if name.len() < 2 {
        return Err(err_resp(StatusCode::BAD_REQUEST, "Please enter a key name (min 2 chars)"));
    }
    let scopes = req
        .scopes
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Full Access (Read & Write)")
        .to_string();

    let raw_bytes: [u8; 24] = rand::thread_rng().gen();
    let hex_part = hex::encode(raw_bytes);
    let raw_key = format!("sd_live_{}", hex_part);
    let key_prefix = format!("sd_live_{}••••{}", &hex_part[..6], &hex_part[hex_part.len() - 4..]);
    let key_hash = hash_api_key(&raw_key);

    let client = state.pool.get().await.map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let row = client
        .query_one(
            "INSERT INTO api_keys (name, key_prefix, key_hash, scopes, status) VALUES ($1, $2, $3, $4, 'Active') RETURNING id, created_at",
            &[&name, &key_prefix, &key_hash, &scopes],
        )
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let created: DateTime<Utc> = row.get(1);
    Ok(Json(CreateApiKeyResp {
        key: ApiKeyDto {
            id: row.get(0),
            name: name.to_string(),
            key_prefix,
            scopes,
            status: "Active".to_string(),
            last_used: "Never".to_string(),
            created_at: created.format("%d %b %Y, %H:%M").to_string(),
        },
        raw_key,
    }))
}

async fn toggle_api_key(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
    Json(req): Json<ToggleApiKeyReq>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<ApiError>)> {
    require_admin(&headers, &state)?;
    let status = if req.status == "Revoked" { "Revoked" } else { "Active" };
    let client = state.pool.get().await.map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    client
        .execute("UPDATE api_keys SET status = $1 WHERE id = $2", &[&status, &id])
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    Ok(Json(serde_json::json!({ "ok": true, "status": status })))
}

async fn delete_api_key(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(id): Path<i64>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<ApiError>)> {
    require_admin(&headers, &state)?;
    let client = state.pool.get().await.map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    client
        .execute("DELETE FROM api_keys WHERE id = $1", &[&id])
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    Ok(Json(serde_json::json!({ "deleted": true })))
}

async fn public_api_store_data(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<ApiError>)> {
    let raw_key = headers
        .get("x-api-key")
        .and_then(|v| v.to_str().ok())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| err_resp(StatusCode::UNAUTHORIZED, "Missing X-API-Key header"))?;

    let key_hash = hash_api_key(raw_key);
    let client = state.pool.get().await.map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let key_row = client
        .query_opt("SELECT id, name, scopes, status FROM api_keys WHERE key_hash = $1", &[&key_hash])
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .ok_or_else(|| err_resp(StatusCode::UNAUTHORIZED, "Invalid API key"))?;

    let status: String = key_row.get(3);
    if status != "Active" {
        return Err(err_resp(StatusCode::FORBIDDEN, "This API key has been revoked"));
    }
    let key_id: i64 = key_row.get(0);
    let key_name: String = key_row.get(1);
    let key_scopes: String = key_row.get(2);
    client.execute("UPDATE api_keys SET last_used_at = NOW() WHERE id = $1", &[&key_id]).await.ok();

    let prod_rows = client
        .query("SELECT id, slug, name, price_inr, color FROM products ORDER BY id ASC", &[])
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
    let products: Vec<serde_json::Value> = prod_rows
        .into_iter()
        .map(|r| serde_json::json!({
            "id": r.get::<_, i64>(0),
            "slug": r.get::<_, String>(1),
            "name": r.get::<_, String>(2),
            "price_inr": r.get::<_, i32>(3),
            "color": r.get::<_, String>(4),
        }))
        .collect();
    let total_orders: i64 = client.query_one("SELECT COUNT(*) FROM orders", &[]).await.map(|r| r.get(0)).unwrap_or(0);

    Ok(Json(serde_json::json!({
        "authenticated_key": key_name,
        "scopes": key_scopes,
        "store": "SMILEDRIVE Official Store",
        "total_orders": total_orders,
        "products": products
    })))
}

// ─── BAILEYS WHATSAPP INTERNAL HTTP CLIENT + OTP ENDPOINTS ─────────────────
async fn wa_call(
    state: &AppState,
    method: &str,
    path: &str,
    body: Option<serde_json::Value>,
) -> Result<(u16, serde_json::Value), (StatusCode, Json<ApiError>)> {
    let addr = format!("{}:{}", state.wa_host, state.wa_port);
    let mut stream = TcpStream::connect(&addr).await.map_err(|_| {
        err_resp(
            StatusCode::SERVICE_UNAVAILABLE,
            "WhatsApp service is starting up. Please try again in a few seconds.",
        )
    })?;

    let payload = body.map(|v| v.to_string()).unwrap_or_default();
    let req_str = format!(
        "{method} {path} HTTP/1.1\r\nHost: {addr}\r\nX-Internal-Key: {key}\r\nContent-Type: application/json\r\nContent-Length: {len}\r\nConnection: close\r\n\r\n{payload}",
        method = method,
        path = path,
        addr = addr,
        key = state.wa_key,
        len = payload.len(),
        payload = payload
    );

    stream
        .write_all(req_str.as_bytes())
        .await
        .map_err(|e| err_resp(StatusCode::BAD_GATEWAY, format!("WA write error: {}", e)))?;

    let mut raw = Vec::new();
    stream
        .read_to_end(&mut raw)
        .await
        .map_err(|e| err_resp(StatusCode::BAD_GATEWAY, format!("WA read error: {}", e)))?;

    let resp_str = String::from_utf8_lossy(&raw);
    let mut parts = resp_str.splitn(2, "\r\n\r\n");
    let head = parts.next().unwrap_or("");
    let body_raw = parts.next().unwrap_or("{}");

    let status_code = head
        .lines()
        .next()
        .and_then(|l| l.split_whitespace().nth(1))
        .and_then(|s| s.parse::<u16>().ok())
        .unwrap_or(502);

    // Handle chunked transfer encoding if present
    let clean_body = if head.to_lowercase().contains("transfer-encoding: chunked") {
        let mut out = String::new();
        let mut rem = body_raw;
        while let Some(pos) = rem.find("\r\n") {
            let len_hex = rem[..pos].trim();
            let chunk_len = usize::from_str_radix(len_hex, 16).unwrap_or(0);
            if chunk_len == 0 {
                break;
            }
            let data_start = pos + 2;
            if data_start + chunk_len <= rem.len() {
                out.push_str(&rem[data_start..data_start + chunk_len]);
                rem = &rem[data_start + chunk_len..];
                if let Some(stripped) = rem.strip_prefix("\r\n") {
                    rem = stripped;
                }
            } else {
                break;
            }
        }
        out
    } else {
        body_raw.to_string()
    };

    let json_val: serde_json::Value =
        serde_json::from_str(&clean_body).unwrap_or_else(|_| serde_json::json!({ "raw": clean_body }));
    Ok((status_code, json_val))
}

#[derive(Deserialize)]
struct SendOtpReq {
    name: String,
    whatsapp: String,
}

#[derive(Deserialize)]
struct VerifyOtpReq {
    name: String,
    whatsapp: String,
    otp: String,
}

#[derive(Deserialize)]
struct AdminWaTestReq {
    phone: String,
}

fn normalize_phone_digits(raw: &str) -> Result<(String, String), (StatusCode, Json<ApiError>)> {
    let digits: String = raw.chars().filter(|c| c.is_ascii_digit()).collect();
    let ten = if digits.len() == 12 && digits.starts_with("91") {
        digits[2..].to_string()
    } else if digits.len() == 11 && digits.starts_with('0') {
        digits[1..].to_string()
    } else if digits.len() == 10 {
        digits
    } else {
        return Err(err_resp(
            StatusCode::BAD_REQUEST,
            "Please enter a valid 10-digit WhatsApp number",
        ));
    };
    Ok((format!("91{}", ten), format!("+91{}", ten)))
}

async fn send_whatsapp_otp(
    State(state): State<Arc<AppState>>,
    Json(req): Json<SendOtpReq>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<ApiError>)> {
    let name = req.name.trim().to_string();
    if name.len() < 2 {
        return Err(err_resp(StatusCode::BAD_REQUEST, "Please enter your full name"));
    }
    let (phone_91, clean_wa) = normalize_phone_digits(&req.whatsapp)?;

    let client = state
        .pool
        .get()
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    // Per-number anti-spam rate limits: 30s cooldown & max 3 OTPs in 15 minutes
    let recent_30s: i64 = client
        .query_one(
            "SELECT COUNT(*) FROM otp_verifications WHERE phone = $1 AND created_at > NOW() - INTERVAL '30 seconds'",
            &[&phone_91],
        )
        .await
        .map(|r| r.get(0))
        .unwrap_or(0);
    if recent_30s > 0 {
        return Err(err_resp(
            StatusCode::TOO_MANY_REQUESTS,
            "Please wait 30 seconds before requesting another OTP.",
        ));
    }

    let recent_15m: i64 = client
        .query_one(
            "SELECT COUNT(*) FROM otp_verifications WHERE phone = $1 AND created_at > NOW() - INTERVAL '15 minutes'",
            &[&phone_91],
        )
        .await
        .map(|r| r.get(0))
        .unwrap_or(0);
    if recent_15m >= 3 {
        return Err(err_resp(
            StatusCode::TOO_MANY_REQUESTS,
            "Too many OTP requests for this number. Please try again after 15 minutes.",
        ));
    }

    let otp_num: u32 = rand::thread_rng().gen_range(100000..=999999);
    let otp_code = otp_num.to_string();
    let msg = format!(
        "Hi {}! Your *SMILEDRIVE®* Login OTP is *{}*.\n\nValid for 5 minutes. Do not share this code with anyone.",
        name, otp_code
    );

    let (wa_status, wa_json) = wa_call(
        &state,
        "POST",
        "/send",
        Some(serde_json::json!({ "phone": phone_91, "message": msg })),
    )
    .await?;

    if wa_status != 200 {
        let err_msg = wa_json
            .get("error")
            .and_then(|v| v.as_str())
            .unwrap_or("Could not send WhatsApp OTP right now. Please try again.");
        let st = StatusCode::from_u16(wa_status).unwrap_or(StatusCode::BAD_GATEWAY);
        return Err(err_resp(st, err_msg));
    }

    client
        .execute(
            "INSERT INTO otp_verifications (phone, full_name, code, expires_at) VALUES ($1, $2, $3, NOW() + INTERVAL '5 minutes')",
            &[&phone_91, &name, &otp_code],
        )
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    Ok(Json(serde_json::json!({
        "ok": true,
        "whatsapp": clean_wa,
        "expires_in_seconds": 300,
        "message": format!("6-digit OTP sent to your WhatsApp ({})", clean_wa)
    })))
}

async fn verify_whatsapp_otp(
    State(state): State<Arc<AppState>>,
    Json(req): Json<VerifyOtpReq>,
) -> Result<Json<AuthResp>, (StatusCode, Json<ApiError>)> {
    let name = req.name.trim().to_string();
    let otp = req.otp.trim().to_string();
    if otp.len() != 6 || !otp.chars().all(|c| c.is_ascii_digit()) {
        return Err(err_resp(StatusCode::BAD_REQUEST, "Please enter the 6-digit OTP"));
    }
    let (phone_91, clean_wa) = normalize_phone_digits(&req.whatsapp)?;

    let client = state
        .pool
        .get()
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let row_opt = client
        .query_opt(
            "SELECT id, full_name, code, attempts, (expires_at < NOW()) AS is_expired
             FROM otp_verifications
             WHERE phone = $1 AND verified = FALSE
             ORDER BY id DESC LIMIT 1",
            &[&phone_91],
        )
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let row = row_opt.ok_or_else(|| {
        err_resp(
            StatusCode::BAD_REQUEST,
            "No active OTP found. Please request a new WhatsApp OTP.",
        )
    })?;

    let otp_id: i64 = row.get(0);
    let stored_name: String = row.get(1);
    let stored_code: String = row.get(2);
    let attempts: i32 = row.get(3);
    let is_expired: bool = row.get(4);

    if is_expired {
        return Err(err_resp(StatusCode::BAD_REQUEST, "OTP has expired. Please resend OTP."));
    }
    if attempts >= 5 {
        return Err(err_resp(
            StatusCode::TOO_MANY_REQUESTS,
            "Too many wrong attempts. Please request a new OTP.",
        ));
    }
    if stored_code != otp {
        client
            .execute("UPDATE otp_verifications SET attempts = attempts + 1 WHERE id = $1", &[&otp_id])
            .await
            .ok();
        return Err(err_resp(StatusCode::UNAUTHORIZED, "Invalid OTP. Please check your WhatsApp message."));
    }

    client
        .execute("UPDATE otp_verifications SET verified = TRUE WHERE id = $1", &[&otp_id])
        .await
        .ok();

    let final_name = if name.len() >= 2 { name } else { stored_name };
    let synthetic_email = format!("{}@whatsapp.smiledrive.in", phone_91);
    let ph = hash_password(&phone_91, &make_salt());

    let urow = client
        .query_one(
            "INSERT INTO users (email, name, password_hash, role, car_model, whatsapp)
             VALUES ($1, $2, $3, 'customer', 'Not checked yet', $4)
             ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, whatsapp = EXCLUDED.whatsapp, last_login_at = NOW()
             RETURNING id, email, name, role, car_model",
            &[&synthetic_email, &final_name, &ph, &clean_wa],
        )
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let user = UserDto {
        id: urow.get(0),
        email: clean_wa.clone(),
        name: urow.get(2),
        role: urow.get(3),
        car_model: urow.get(4),
    };
    let token = sign_token(&state.jwt_secret, user.id, &user.email, &user.role);
    Ok(Json(AuthResp {
        token,
        user,
        message: format!("Welcome, {}! Verified with WhatsApp OTP.", final_name),
    }))
}

async fn admin_wa_status(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<ApiError>)> {
    require_admin(&headers, &state)?;
    let (_st, json_val) = wa_call(&state, "GET", "/status", None).await?;
    Ok(Json(json_val))
}

async fn admin_wa_reconnect(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<ApiError>)> {
    require_admin(&headers, &state)?;
    let (_st, json_val) = wa_call(&state, "POST", "/reconnect", None).await?;
    Ok(Json(json_val))
}

async fn admin_wa_logout(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<ApiError>)> {
    require_admin(&headers, &state)?;
    let (_st, json_val) = wa_call(&state, "POST", "/logout", None).await?;
    Ok(Json(json_val))
}

async fn admin_wa_test(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(req): Json<AdminWaTestReq>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<ApiError>)> {
    require_admin(&headers, &state)?;
    let (phone_91, clean_wa) = normalize_phone_digits(&req.phone)?;
    let msg = "Hello from *SMILEDRIVE®*! Your WhatsApp OTP connection is active and working 24x7.";
    let (st, json_val) = wa_call(
        &state,
        "POST",
        "/send",
        Some(serde_json::json!({ "phone": phone_91, "message": msg })),
    )
    .await?;
    if st != 200 {
        let err_msg = json_val
            .get("error")
            .and_then(|v| v.as_str())
            .unwrap_or("Failed to send test message");
        return Err(err_resp(StatusCode::from_u16(st).unwrap_or(StatusCode::BAD_GATEWAY), err_msg));
    }
    Ok(Json(serde_json::json!({
        "ok": true,
        "message": format!("Test WhatsApp message sent to {}", clean_wa)
    })))
}

#[tokio::main]
async fn main() {
    let mut cfg = Config::new();
    cfg.host = Some(env::var("PGHOST").unwrap_or_else(|_| "postgres".to_string()));
    cfg.port = Some(env::var("PGPORT").ok().and_then(|s| s.parse().ok()).unwrap_or(5432));
    cfg.user = Some(env::var("PGUSER").unwrap_or_else(|_| "smiledrive".to_string()));
    cfg.password = Some(env::var("PGPASSWORD").unwrap_or_else(|_| "SmileDrivePG_2026!".to_string()));
    cfg.dbname = Some(env::var("PGDATABASE").unwrap_or_else(|_| "smiledrive_db".to_string()));

    let pool = cfg.create_pool(Some(Runtime::Tokio1), NoTls).expect("Create PG pool");

    // Wait for PostgreSQL readiness on container boot
    for attempt in 1..=20 {
        if let Ok(c) = pool.get().await {
            if c.query_one("SELECT 1", &[]).await.is_ok() {
                break;
            }
        }
        eprintln!("Waiting for PostgreSQL ({}/20)...", attempt);
        sleep(Duration::from_secs(1)).await;
    }

    init_db(&pool).await;
    let jwt_secret = env::var("JWT_SECRET").unwrap_or_else(|_| "smiledrive-rust-pg-secret-2026".to_string());
    let wa_host = env::var("WA_HOST").unwrap_or_else(|_| "whatsapp-service".to_string());
    let wa_port: u16 = env::var("WA_PORT").ok().and_then(|s| s.parse().ok()).unwrap_or(3100);
    let wa_key = env::var("WA_INTERNAL_KEY").unwrap_or_else(|_| "smiledrive-wa-internal-2026".to_string());
    let state = Arc::new(AppState { pool, jwt_secret, wa_host, wa_port, wa_key });

    let app = Router::new()
        .route("/api/health", get(health))
        .route("/api/visit", post(record_visit))
        .route("/api/auth/register", post(register_user))
        .route("/api/auth/whatsapp-login", post(whatsapp_login))
        .route("/api/auth/send-otp", post(send_whatsapp_otp))
        .route("/api/auth/verify-otp", post(verify_whatsapp_otp))
        .route("/api/auth/login", post(login_user))
        .route("/api/auth/admin-login", post(admin_login))
        .route("/api/auth/me", get(auth_me))
        .route("/api/products", get(list_products).post(create_product))
        .route("/api/products/:id", delete(delete_product))
        .route("/api/orders", get(list_orders).post(create_order))
        .route("/api/orders/:id", patch(update_order_status))
        .route("/api/customers", get(list_customers))
        .route("/api/chats", get(list_chats).post(create_chat).delete(clear_chats))
        .route("/api/admin/overview", get(admin_overview))
        .route("/api/admin/api-keys", get(list_api_keys).post(create_api_key))
        .route("/api/admin/api-keys/:id", patch(toggle_api_key).delete(delete_api_key))
        .route("/api/admin/whatsapp/status", get(admin_wa_status))
        .route("/api/admin/whatsapp/reconnect", post(admin_wa_reconnect))
        .route("/api/admin/whatsapp/logout", post(admin_wa_logout))
        .route("/api/admin/whatsapp/test", post(admin_wa_test))
        .route("/api/v1/store-data", get(public_api_store_data))
        .with_state(state);

    let listener = tokio::net::TcpListener::bind("0.0.0.0:8080").await.expect("Bind 8080");
    println!("SMILEDRIVE Rust + PostgreSQL API listening on 0.0.0.0:8080");
    axum::serve(listener, app).await.expect("Serve Axum");
}
