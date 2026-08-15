import { Express } from "express";
import multer from "multer";
import path from "path";
import { v4 as uuidv4 } from "uuid";
import JSZip from "jszip";
import fs from "fs";
import { parseAspProject } from "./parser/projectAnalyzer";
import { convertProject } from "./converter/conversionEngine";
import { decodeAspBuffer } from "./utils/decoder";

// Configure multer for file uploads
const upload = multer({ 
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 } // 50MB
});

// Projects memory store with disk backup
const projects = new Map<string, any>();
const UPLOADS_DIR = path.join(process.cwd(), "uploads");
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function saveProject(project: any) {
  try {
    projects.set(project.id, project);
    const filePath = path.join(UPLOADS_DIR, `${project.id}.json`);
    fs.writeFileSync(filePath, JSON.stringify(project), "utf-8");
  } catch (err) {
    console.error("Error persisting project to disk:", err);
  }
}

function getProject(id: string): any {
  if (!id) return null;
  if (projects.has(id)) {
    return projects.get(id);
  }
  try {
    const filePath = path.join(UPLOADS_DIR, `${id}.json`);
    if (fs.existsSync(filePath)) {
      const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));
      projects.set(id, data);
      return data;
    }
  } catch (err) {
    console.error("Error reading project from disk:", err);
  }
  return null;
}

export function registerApiRoutes(app: Express) {
  
  // 1. Upload Project
  app.post("/api/projects/upload", upload.single("file"), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
      }

      const projectId = uuidv4();
      const zip = new JSZip();
      
      const loadedZip = await zip.loadAsync(req.file.buffer);
      const files: any[] = [];

      for (const [filename, zipEntry] of Object.entries(loadedZip.files)) {
        if (!zipEntry.dir && (filename.endsWith('.asp') || filename.endsWith('.inc') || filename.endsWith('.vbs') || filename.endsWith('.html'))) {
          const buffer = await zipEntry.async("nodebuffer");
          const decoded = decodeAspBuffer(buffer);
          files.push({ 
            path: filename, 
            content: decoded.decodedSource,
            encoding: decoded.encoding,
            status: decoded.status,
            byteLength: decoded.byteLength
          });
        }
      }

      // Initial Analysis
      const analysis = parseAspProject(files);

      const projectData = {
        id: projectId,
        name: req.file.originalname,
        uploadedAt: new Date(),
        status: "UPLOADED",
        files,
        analysis,
        results: null
      };

      saveProject(projectData);

      res.json({ projectId, analysis });
    } catch (error: any) {
      console.error(error);
      res.status(500).json({ error: "Failed to process upload", details: error.message });
    }
  });

  // 2. Get Project Status
  app.get("/api/projects/:id", (req, res) => {
    const project = getProject(req.params.id);
    if (!project) return res.status(404).json({ error: "Project not found" });
    
    // Omit full file contents for status payload
    const { files, ...projectInfo } = project;
    res.json(projectInfo);
  });

  // 2.5 Get Original Source Code
  app.get("/api/projects/:id/source", (req, res) => {
    const project = getProject(req.params.id);
    if (!project) return res.status(404).json({ error: "Project not found" });
    
    const filePath = req.query.path as string;
    if (!filePath) return res.status(400).json({ error: "File path required" });

    const file = project.files.find((f: any) => f.path === filePath);
    if (!file) return res.status(404).json({ error: "File not found" });

    res.json({
      path: file.path,
      content: file.content,
      encoding: file.encoding,
      status: file.status,
      byteLength: file.byteLength
    });
  });

  // 3. Start Conversion (Supports whole project or selective file list)
  app.post("/api/projects/:id/convert", async (req, res) => {
    const project = getProject(req.params.id);
    if (!project) return res.status(404).json({ error: "Project not found" });

    const selectedPaths = Array.isArray(req.body?.selectedPaths) ? req.body.selectedPaths : undefined;

    project.status = "CONVERTING";

    try {
      const results = await convertProject(project, selectedPaths);
      project.results = results;
      project.status = "COMPLETED";
      saveProject(project);
      res.json({ message: "Conversion completed", status: "COMPLETED", results });
    } catch (error: any) {
      console.error("Conversion failed:", error);
      project.status = "COMPLETED"; // Reset so subsequent batches are not blocked
      project.error = error?.message || error;
      saveProject(project);
      res.status(500).json({ error: "Conversion failed", details: error?.message || String(error) });
    }
  });

  // 4. Get Conversion Results
  app.get("/api/projects/:id/results", (req, res) => {
    const project = getProject(req.params.id);
    if (!project) return res.status(404).json({ error: "Project not found" });
    if (project.status !== "COMPLETED") return res.status(400).json({ error: "Project not completed" });
    
    res.json(project.results);
  });

  // 5. Download Results ZIP
  app.get("/api/projects/:id/download", async (req, res) => {
    const project = getProject(req.params.id);
    if (!project) return res.status(404).json({ error: "Project not found" });
    if (project.status !== "COMPLETED" || !project.results) {
      return res.status(400).json({ error: "Project not completed" });
    }

    const zip = new JSZip();
    
    for (const fileResult of project.results.files) {
      if (fileResult.phpContent) {
        zip.file(fileResult.targetPath, fileResult.phpContent);
      }
    }

    const buffer = await zip.generateAsync({ type: "nodebuffer" });
    
    res.set("Content-Type", "application/zip");
    res.set("Content-Disposition", `attachment; filename="${project.name}-php8.4.zip"`);
    res.send(buffer);
  });
}
