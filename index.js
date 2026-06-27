const OTPAuth = require('otpauth');
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const QRCode = require('qrcode');

const app = express();
app.use(express.json());
app.use(cors());
app.use(express.static('public'));

mongoose.connect('mongodb://127.0.0.1:27017/authenticator')
  .then(() => console.log('Base de datos conectada'))
  .catch((error) => console.log('Hubo un problema:', error));

// Molde para guardar la información
const registroSchema = new mongoose.Schema({
  servicio: String,
  usuario: String,
  estado: { type: String, default: 'Pendiente' },
  secreto: String 
});

// AQUI ESTABA EL ERROR: RegistroSchema iba con minúscula
const Registro = mongoose.model('Registro', registroSchema);

// 1. RUTA PARA CREAR EL QR (Esta faltaba)
app.post('/crear-alta', async (req, res) => {
  let secretoNuevo = new OTPAuth.Secret().base32;

  const nuevoRegistro = new Registro({
    servicio: req.body.servicio,
    usuario: req.body.usuario,
    estado: 'Pendiente',
    secreto: secretoNuevo
  });
  await nuevoRegistro.save();

  let totp = new OTPAuth.TOTP({
    issuer: req.body.servicio,
    label: req.body.usuario,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: secretoNuevo
  });
  
  let urlParaQR = totp.toString();
  const imagenQR = await QRCode.toDataURL(urlParaQR);
res.json({ qr: imagenQR, id: nuevoRegistro._id });
});

// 2. RUTA PARA LEER LA LISTA (Esta también faltaba)
app.get('/obtener-altas', async (req, res) => {
  const altas = await Registro.find();
  res.json(altas);
});

// 3. Validar el código escrito por el usuario
app.post('/verificar-alta', async (req, res) => {
  const alta = await Registro.findById(req.body.id);

  let totp = new OTPAuth.TOTP({
    issuer: alta.servicio,
    label: alta.usuario,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: alta.secreto 
  });

  let tokenGenerado = totp.generate();

  if (tokenGenerado === req.body.codigo) {
    alta.estado = 'Activo';
    await alta.save();
    res.json({ exito: true });
  } else {
    res.json({ exito: false });
  }
});

// 4. Revocar el permiso
app.put('/revocar-alta/:id', async (req, res) => {
  const alta = await Registro.findById(req.params.id);
  alta.estado = 'Revocado';
  await alta.save();
  res.json({ mensaje: 'Dato revocado' });
});

app.listen(3000, () => {
  console.log('Servidor corriendo en el puerto 3000');
});