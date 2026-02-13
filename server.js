const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const path = require("path");
const XLSX = require("xlsx"); 
const fs = require("fs");

const db = require("./database");

const app = express();
const PORT = process.env.PORT || 3000;


/* ================= MIDDLEWARE ================= */

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(session({
  secret: "fk-udinus-secret-key-2026",
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 2 }
}));

app.use("/public", express.static(path.join(__dirname, "public")));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

/* ================= AUTH ================= */

function authUser(req,res,next){
  if(!req.session.user) return res.redirect("/login");
  next();
}

function authAdmin(req,res,next){
  if(!req.session.user || req.session.user.role !== "admin")
    return res.redirect("/login");
  next();
}

/* ================= DEFAULT ADMIN ================= */

const admin = db.prepare(
  "SELECT * FROM users WHERE email=?"
).get("admin@fkudinus.ac.id");

if (!admin) {
  const hash = bcrypt.hashSync("admin123", 10);
  db.prepare(`
    INSERT INTO users (nama,email,password,role)
    VALUES (?,?,?,?)
  `).run("Admin FK UDINUS", "admin@fkudinus.ac.id", hash, "admin");
}

/* ================= VIEW ROUTES ================= */

app.get("/", (req,res)=>res.redirect("/login"));
app.get("/login",(req,res)=>res.sendFile(path.join(__dirname,"views","login.html")));
app.get("/register",(req,res)=>res.sendFile(path.join(__dirname,"views","register.html")));

app.get("/dashboard",authUser,(req,res)=>{
  if(req.session.user.role==="admin") return res.redirect("/admin");
  res.sendFile(path.join(__dirname,"views","dashboard.html"));
});

app.get("/pengajuan",authUser,(req,res)=>{
  if(req.session.user.role==="admin") return res.redirect("/admin");
  res.sendFile(path.join(__dirname,"views","pengajuan.html"));
});

app.get("/admin", authAdmin, (req, res) => {
  res.sendFile(path.join(__dirname, "views", "admin.html"));
});
app.get("/tracking", authUser, (req, res) => {
  res.sendFile(path.join(__dirname, "views", "tracking.html"));
});

app.get("/notifikasi", authUser, (req, res) => {
  res.sendFile(path.join(__dirname, "views", "notifikasi.html"));
});

app.get("/arsip", authUser, (req, res) => {
  res.sendFile(path.join(__dirname, "views", "arsip.html"));
});

/* ================= AUTH API ================= */

app.post("/api/register",(req,res)=>{
  const {nama,email,password}=req.body;

  if(!nama||!email||!password)
    return res.json({status:false,message:"Semua field wajib diisi"});

  const exist=db.prepare("SELECT * FROM users WHERE email=?")
    .get(email.toLowerCase());

  if(exist) return res.json({status:false,message:"Email sudah terdaftar"});

  const hash=bcrypt.hashSync(password,10);

  db.prepare("INSERT INTO users (nama,email,password,role) VALUES (?,?,?,?)")
    .run(nama,email.toLowerCase(),hash,"user");

  res.json({status:true});
});

app.post("/api/login",(req,res)=>{
  const {email,password}=req.body;

  const user=db.prepare("SELECT * FROM users WHERE email=?")
    .get(email.toLowerCase());

  if(!user) return res.json({status:false,message:"Email tidak ditemukan"});
  if(!bcrypt.compareSync(password,user.password))
    return res.json({status:false,message:"Password salah"});

  req.session.user={
    id:user.id,
    nama:user.nama,
    email:user.email,
    role:user.role
  };

  res.json({
    status:true,
    redirect:user.role==="admin"?"/admin":"/dashboard"
  });
});

app.post("/api/logout",(req,res)=>{
  req.session.destroy(()=>res.json({status:true}));
});

app.get("/api/session",(req,res)=>{
  if(!req.session.user) return res.json({status:false});
  res.json({status:true,user:req.session.user});
});

/* ================= USER RIWAYAT ================= */

app.get("/api/riwayat", authUser, (req, res) => {

  const data = db.prepare(`
    SELECT id, tipe_surat, status, tanggal_pengajuan
    FROM pengajuan
    WHERE user_id = ?
    ORDER BY id DESC
  `).all(req.session.user.id);

  res.json({ status: true, data });
});
 
/* ================= USER PENGAJUAN ================= */

app.post("/api/pengajuan", authUser, (req,res)=>{

  const { tipe_surat, data_form, lampiran } = req.body;

  if(!tipe_surat || !data_form){
    return res.json({status:false,message:"Data tidak lengkap"});
  }

  try {

    const parsed = JSON.parse(data_form);

    db.prepare(`
      INSERT INTO pengajuan
      (user_id,tipe_surat,data_form,tanggal_pengajuan,status,lampiran)
      VALUES (?,?,?,?,?,?)
    `).run(
      req.session.user.id,
      tipe_surat,
      data_form,
      new Date().toISOString(),
      "Menunggu Verifikasi",
      lampiran || null
    );

    res.json({status:true});

  } catch(err){
    res.json({status:false,message:"Format data salah"});
  }

});

/* ================= ADMIN ================= */

app.get("/api/admin/pengajuan",authAdmin,(req,res)=>{
  const data=db.prepare(`
    SELECT pengajuan.*,users.nama
    FROM pengajuan
    JOIN users ON users.id=pengajuan.user_id
    ORDER BY pengajuan.id DESC
  `).all();

  res.json({status:true,data});
});

app.post("/api/admin/update-status",authAdmin,(req,res)=>{
  const {id,status}=req.body;

  db.prepare("UPDATE pengajuan SET status=? WHERE id=?")
    .run(status,id);

  res.json({status:true});
});

app.post("/api/admin/revisi",authAdmin,(req,res)=>{
  const {id,catatan}=req.body;

  db.prepare(`
    UPDATE pengajuan
    SET status='Perlu Revisi',catatan_admin=?
    WHERE id=?
  `).run(catatan,id);

  res.json({status:true});
});

app.get("/api/admin/detail/:id", authAdmin, (req, res) => {

  const data = db.prepare(`
    SELECT pengajuan.*, users.nama
    FROM pengajuan
    JOIN users ON users.id = pengajuan.user_id
    WHERE pengajuan.id = ?
  `).get(req.params.id);

  if (!data) return res.json({ status: false });

  res.json({ status: true, data });
});

/* ================= ADMIN USERS ================= */

app.get("/api/admin/users", authAdmin, (req,res)=>{
  const data = db.prepare(`
    SELECT id,nama,email,role
    FROM users
    ORDER BY id DESC
  `).all();

  res.json({status:true,data});
});

app.post("/api/admin/reset-user", authAdmin, (req,res)=>{
  const { id, newPassword } = req.body;

  if(!id || !newPassword || newPassword.length < 6){
    return res.json({status:false});
  }

  const hash = bcrypt.hashSync(newPassword,10);

  db.prepare("UPDATE users SET password=? WHERE id=?")
    .run(hash,id);

  res.json({status:true});
});

/* ================= START ================= */

app.listen(PORT,()=>{
  console.log("Server running on http://localhost:"+PORT);
});
