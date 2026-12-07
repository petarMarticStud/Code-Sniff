const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

if (!process.env.GROQ_API_KEY) {
    console.log("Error: GROQ_API_KEY wurde nicht gefunden.");
} else {
    console.log("API-Key geladen");
}

// Routen erst nach dotenv laden – analysis/ai.js braucht beim Start den GROQ_API_KEY
app.use('/api', require('./routes/analysisRoutes'));           // Einzeldatei-Analyse (bestehend)
app.use('/api/project', require('./routes/projectRoutes'));    // SHRD M1: Upload
app.use('/api/projects', require('./routes/experimentRoutes')); // PM M1–M5: Experiment

const PORT = 3000;
app.listen(PORT, () => console.log(`🚀 Server läuft auf Port ${PORT}`));
