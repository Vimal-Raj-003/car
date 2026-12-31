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
use tokio::time::{sleep, Duration};
use tokio_postgres::NoTls;

type HmacSha256 = Hmac<Sha256>;

#[derive(Clone)]
struct AppState {
    pool: Pool,
    jwt_secret: String,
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
    let state = Arc::new(AppState { pool, jwt_secret });

    let app = Router::new()
        .route("/api/health", get(health))
        .route("/api/visit", post(record_visit))
        .route("/api/auth/register", post(register_user))
        .route("/api/auth/whatsapp-login", post(whatsapp_login))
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
        .with_state(state);

    let listener = tokio::net::TcpListener::bind("0.0.0.0:8080").await.expect("Bind 8080");
    println!("SMILEDRIVE Rust + PostgreSQL API listening on 0.0.0.0:8080");
    axum::serve(listener, app).await.expect("Serve Axum");
}
