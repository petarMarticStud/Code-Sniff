/**
 * SHRD M1: Projekt-Upload (.zip)
 * Eingebunden unter /api/project
 */
const express = require('express');
const multer = require('multer');
const { extractProject, ProjectUploadError, MAX_ZIP_BYTES } = require('../project/projectUpload');
const projectStore = require('../experiment/projectStore');

const router = express.Router();

// SHRD M1: Upload eines kompletten Java-Projekts als .zip
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_ZIP_BYTES } });

router.post('/upload', (req, res) => {
    upload.single('project')(req, res, async (uploadErr) => {
        if (uploadErr) {
            const tooLarge = uploadErr.code === 'LIMIT_FILE_SIZE';
            return res.status(tooLarge ? 413 : 400).json({ error: tooLarge ? 'Archive exceeds 20 MB.' : uploadErr.message });
        }
        if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });
        if (!req.file.originalname.toLowerCase().endsWith('.zip')) {
            return res.status(400).json({ error: 'Only .zip archives are accepted.' });
        }

        try {
            const project = extractProject(req.file.buffer, req.file.originalname);
            // PM NF1: Original schreibgeschützt speichern; spätere Änderungen nur in Arbeitskopien
            const manifest = await projectStore.saveOriginalProject(project);
            res.json({ status: 'success', data: { ...project, projectId: manifest.projectId } });
        } catch (err) {
            if (err instanceof ProjectUploadError) return res.status(err.status).json({ error: err.message });
            console.error('Project upload failed:', err);
            res.status(500).json({ error: 'Project could not be processed.' });
        }
    });
});

module.exports = router;
