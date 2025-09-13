const express = require('express');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const bodyParser = require('body-parser');

const app = express();
const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0';

app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// DB setup
const dbFile = path.join(__dirname, 'data.sqlite3');
const db = new sqlite3.Database(dbFile);

db.serialize(()=>{
  db.run(`CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    price INTEGER NOT NULL,
    sku TEXT
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS sales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    datetime TEXT NOT NULL,
    total INTEGER NOT NULL,
    note TEXT
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS sale_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id INTEGER,
    product_id INTEGER,
    name TEXT,
    qty INTEGER,
    price INTEGER,
    subtotal INTEGER
  )`);
});

// API routes
app.get('/api/products', (req,res)=>{
  const q = req.query.q ? `%${req.query.q}%` : null;
  if(q){
    db.all('SELECT * FROM products WHERE name LIKE ? OR sku LIKE ? ORDER BY id DESC', [q,q], (err,rows)=>{
      if(err) return res.status(500).json({error:err.message});
      res.json(rows);
    });
  } else {
    db.all('SELECT * FROM products ORDER BY id DESC', (err,rows)=>{
      if(err) return res.status(500).json({error:err.message});
      res.json(rows);
    });
  }
});

app.post('/api/products', (req,res)=>{
  const {name, price, sku} = req.body;
  db.run('INSERT INTO products (name, price, sku) VALUES (?,?,?)',[name, price||0, sku||null], function(err){
    if(err) return res.status(500).json({error:err.message});
    db.get('SELECT * FROM products WHERE id=?',[this.lastID], (err,row)=>{
      if(err) return res.status(500).json({error:err.message});
      res.json(row);
    });
  });
});

app.put('/api/products/:id', (req,res)=>{
  const id = req.params.id;
  const {name, price, sku} = req.body;
  db.run('UPDATE products SET name=?, price=?, sku=? WHERE id=?',[name, price||0, sku||null, id], function(err){
    if(err) return res.status(500).json({error:err.message});
    db.get('SELECT * FROM products WHERE id=?',[id], (err,row)=>{
      if(err) return res.status(500).json({error:err.message});
      res.json(row);
    });
  });
});

app.delete('/api/products/:id', (req,res)=>{
  const id = req.params.id;
  db.run('DELETE FROM products WHERE id=?',[id], function(err){
    if(err) return res.status(500).json({error:err.message});
    res.json({ok:true});
  });
});

app.get('/api/sales', (req,res)=>{
  db.all('SELECT * FROM sales ORDER BY datetime DESC', (err,rows)=>{
    if(err) return res.status(500).json({error:err.message});
    res.json(rows);
  });
});

app.post('/api/sales', (req,res)=>{
  const {items, note} = req.body;
  if(!items || !items.length) return res.status(400).json({error:'items required'});
  const total = items.reduce((s,it)=> s+(it.price||0)*(it.qty||0), 0);
  const datetime = new Date().toISOString();
  db.run('INSERT INTO sales (datetime,total,note) VALUES (?,?,?)',[datetime,total,note||null], function(err){
    if(err) return res.status(500).json({error:err.message});
    const sale_id = this.lastID;
    const stmt = db.prepare('INSERT INTO sale_items (sale_id,product_id,name,qty,price,subtotal) VALUES (?,?,?,?,?,?)');
    for(const it of items){
      stmt.run([sale_id,it.product_id||null,it.name,it.qty,it.price,it.price*it.qty]);
    }
    stmt.finalize();
    db.get('SELECT * FROM sales WHERE id=?',[sale_id], (err,row)=>{
      if(err) return res.status(500).json({error:err.message});
      res.json(row);
    });
  });
});

app.listen(PORT, HOST, ()=>{
  console.log(`Server running at http://${HOST}:${PORT}`);
});
