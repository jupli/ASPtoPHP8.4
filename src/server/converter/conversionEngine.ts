import { Engine } from "php-parser";
import { v4 as uuidv4 } from "uuid";
import { GoogleGenAI } from "@google/genai";
import { compileVBScript } from "./compiler/vbsCompiler";

// Configure PHP Parser for PHP 8.4 syntax check
const phpParser = new Engine({
  parser: {
    extractDoc: false,
    php7: true,
    // Note: php-parser supports up to latest standard syntax, we treat it as 8+ validation
  },
  ast: {
    withPositions: true
  }
});

let ai: GoogleGenAI | null = null;
try {
  if (process.env.GEMINI_API_KEY) {
    ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
} catch (e) {
  // Ignore
}

export interface ConversionWarning {
  line?: number;
  message: string;
  construct: string;
}

export interface FileConversionResult {
  sourcePath: string;
  targetPath: string;
  status: "CONVERTED" | "CONVERTED_WITH_WARNINGS" | "MANUAL_REVIEW_REQUIRED" | "VALIDATION_FAILED" | "FAILED" | "SKIPPED";
  phpContent?: string;
  warnings: ConversionWarning[];
  isValidPhp: boolean;
  parseError?: string;
}

export interface ProjectConversionResult {
  id: string;
  completedAt: Date;
  files: FileConversionResult[];
  summary: {
    total: number;
    success: number;
    warnings: number;
    failed: number;
    manualReview: number;
    validationFailed: number;
    skipped: number;
  }
}

export async function convertProject(project: any, selectedPaths?: string[]): Promise<ProjectConversionResult> {
  const existingResultsMap = new Map<string, FileConversionResult>();
  if (project.results?.files) {
    for (const prevRes of project.results.files) {
      if (prevRes && prevRes.sourcePath) {
        existingResultsMap.set(prevRes.sourcePath, prevRes);
      }
    }
  }

  const selectedSet = selectedPaths ? new Set(selectedPaths) : null;
  const results: FileConversionResult[] = [];
  const summary = {
    total: project.files ? project.files.length : 0,
    success: 0,
    warnings: 0,
    failed: 0,
    manualReview: 0,
    validationFailed: 0,
    skipped: 0
  };

  for (const file of (project.files || [])) {
    if (!file || !file.path) continue;
    const isSelected = selectedSet === null || selectedSet.has(file.path);

    if (!isSelected) {
      // If file was already converted in a previous run, retain its result
      if (existingResultsMap.has(file.path)) {
        const prev = existingResultsMap.get(file.path)!;
        results.push(prev);
        if (prev.status === "CONVERTED") summary.success++;
        else if (prev.status === "CONVERTED_WITH_WARNINGS") summary.warnings++;
        else if (prev.status === "VALIDATION_FAILED") summary.validationFailed++;
        else if (prev.status === "MANUAL_REVIEW_REQUIRED") summary.manualReview++;
        else if (prev.status === "SKIPPED") summary.skipped++;
        else summary.failed++;
      } else {
        // File not selected and not yet converted
        results.push({
          sourcePath: file.path,
          targetPath: (file.path || "").replace(/\.asp$/i, '.php').replace(/\.inc$/i, '.php'),
          status: "SKIPPED",
          phpContent: undefined,
          warnings: [],
          isValidPhp: false
        });
        summary.skipped++;
      }
      continue;
    }

    // Convert file
    try {
      if (file.path.endsWith('.asp') || file.path.endsWith('.inc')) {
        const result = await convertFile(file.path, file.content || "");
        results.push(result);

        if (result.status === "CONVERTED") summary.success++;
        else if (result.status === "CONVERTED_WITH_WARNINGS") summary.warnings++;
        else if (result.status === "VALIDATION_FAILED") summary.validationFailed++;
        else if (result.status === "MANUAL_REVIEW_REQUIRED") summary.manualReview++;
        else summary.failed++;
      } else {
        // Non-ASP files
        results.push({
          sourcePath: file.path,
          targetPath: file.path,
          status: "CONVERTED",
          phpContent: file.content || "",
          warnings: [],
          isValidPhp: true
        });
        summary.success++;
      }
    } catch (fileErr: any) {
      results.push({
        sourcePath: file.path,
        targetPath: file.path.replace(/\.asp$/i, '.php').replace(/\.inc$/i, '.php'),
        status: "FAILED",
        warnings: [],
        isValidPhp: false,
        parseError: fileErr?.message || String(fileErr)
      });
      summary.failed++;
    }
  }

  return {
    id: project.id,
    completedAt: new Date(),
    files: results,
    summary
  };
}

async function convertFile(path: string, content: string): Promise<FileConversionResult> {
    let targetPath = (path || "converted.php").replace(/\.asp$/i, '.php').replace(/\.inc$/i, '.php');
    const warnings: ConversionWarning[] = [];
    
    try {
        let phpCode = typeof content === "string" ? content : String(content || "");

        // 1. Process Includes
        phpCode = phpCode.replace(/<!--\s*#include\s+(file|virtual)\s*=\s*"([^"]+)"\s*-->/gi, (match, type, incPath) => {
            const phpIncPath = incPath.replace(/\.asp$/i, '.php').replace(/\.inc$/i, '.php');
            return `<?php include_once '${phpIncPath}'; ?>`;
        });

        // 2. Process <%= ... %> (Inline Echo)
        phpCode = phpCode.replace(/<%=([\s\S]*?)%>/g, (match, expr) => {
            let phpExpr = translateExpression(expr.trim(), warnings);
            return `<?php echo ${phpExpr}; ?>`;
        });

        // 3. Parse and compile the entire ASP file (VBScript + HTML mixed)
        phpCode = compileVBScript(phpCode, warnings, true);

        // 4. Validate Syntax
        let isValidPhp = false;
    let parseError = undefined;
    let status: FileConversionResult["status"] = "CONVERTED";

    try {
      // Create a dummy wrapper if it contains HTML outside PHP tags to parse properly
      // Actually php-parser parses mixed HTML/PHP just like PHP does.
      phpParser.parseCode(phpCode, path);
      isValidPhp = true;
    } catch (e: any) {
      isValidPhp = false;
      parseError = e.message;
      status = "VALIDATION_FAILED";
    }

    if (isValidPhp && warnings.length > 0) {
      if (warnings.some(w => w.message.includes("MANUAL_REVIEW_REQUIRED"))) {
        status = "MANUAL_REVIEW_REQUIRED";
      } else {
        status = "CONVERTED_WITH_WARNINGS";
      }
    }

    return {
      sourcePath: path,
      targetPath,
      status,
      phpContent: phpCode,
      warnings,
      isValidPhp,
      parseError
    };
  } catch (error: any) {
    return {
      sourcePath: path,
      targetPath,
      status: "FAILED",
      warnings: [],
      isValidPhp: false,
      parseError: error.message
    };
  }
}

// Very basic deterministic VBScript to PHP translation
function translateVBScriptBlock(code: string, warnings: ConversionWarning[]): string {
  let lines = code.split(/\r?\n/);
  let phpLines = [];

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].trim();
    if (!line) continue;

    // Comments
    if (line.startsWith("'") || line.startsWith("REM ")) {
      phpLines.push(`// ${line.replace(/^('|REM\s+)/i, '')}`);
      continue;
    }

    // Output
    if (line.match(/^Response\.Write\s*(.*)/i)) {
      const expr = line.replace(/^Response\.Write\s*(.*)/i, '$1');
      phpLines.push(`echo ${translateExpression(expr, warnings)};`);
      continue;
    }

    // Redirect
    if (line.match(/^Response\.Redirect\s*(.*)/i)) {
       const expr = line.replace(/^Response\.Redirect\s*(.*)/i, '$1');
       phpLines.push(`header("Location: " . ${translateExpression(expr, warnings)});`);
       phpLines.push(`exit;`);
       continue;
    }

    // Variables & Const
    if (line.match(/^Dim\s+(.*)/i)) {
      const vars = line.replace(/^Dim\s+(.*)/i, '$1').split(',');
      vars.forEach(v => {
        const vName = v.trim();
        if (vName.includes('(')) {
           // It's an array
           const cleanName = vName.substring(0, vName.indexOf('('));
           phpLines.push(`$${cleanName} = [];`);
        } else {
           phpLines.push(`$${vName} = null;`);
        }
      });
      continue;
    }

    // Variable assignment
    if (line.match(/^Set\s+(\w+)\s*=\s*(.*)/i)) {
      const match = line.match(/^Set\s+(\w+)\s*=\s*(.*)/i);
      phpLines.push(`$${match![1]} = ${translateExpression(match![2], warnings)};`);
      continue;
    }
    
    // Server.CreateObject
    if (line.match(/Server\.CreateObject\s*\(\s*['"](.*)['"]\s*\)/i)) {
      warnings.push({ line: i+1, message: "Server.CreateObject requires manual mapping.", construct: "COM Object" });
      const obj = line.replace(/.*Server\.CreateObject\s*\(\s*['"](.*)['"]\s*\).*/i, '$1');
      phpLines.push(`// MANUAL_REVIEW_REQUIRED: CreateObject ${obj}`);
      line = line.replace(/Server\.CreateObject\s*\(\s*['"](.*)['"]\s*\)/gi, `new COM("$1")`);
    }

    // ADODB Recordset/Connection
    if (line.toLowerCase().includes('adodb.')) {
       warnings.push({ line: i+1, message: "ADODB usage detected. Consider PDO abstraction.", construct: "Database" });
    }

    // If Statements
    if (line.match(/^If\s+(.*)\s+Then/i)) {
      const condition = line.match(/^If\s+(.*)\s+Then/i)![1];
      phpLines.push(`if (${translateExpression(condition, warnings)}) {`);
      continue;
    }
    if (line.match(/^ElseIf\s+(.*)\s+Then/i)) {
      const condition = line.match(/^ElseIf\s+(.*)\s+Then/i)![1];
      phpLines.push(`} elseif (${translateExpression(condition, warnings)}) {`);
      continue;
    }
    if (line.match(/^Else/i)) {
      phpLines.push(`} else {`);
      continue;
    }
    if (line.match(/^End\s+If/i)) {
      phpLines.push(`}`);
      continue;
    }

    // For Loops
    if (line.match(/^For\s+(\w+)\s*=\s*(.*)\s+To\s+(.*)/i)) {
       const match = line.match(/^For\s+(\w+)\s*=\s*(.*)\s+To\s+(.*)/i);
       const v = match![1];
       const start = match![2];
       const end = match![3];
       phpLines.push(`for ($${v} = ${start}; $${v} <= ${end}; $${v}++) {`);
       continue;
    }
    
    if (line.match(/^For\s+Each\s+(\w+)\s+In\s+(.*)/i)) {
      const match = line.match(/^For\s+Each\s+(\w+)\s+In\s+(.*)/i);
      const v = match![1];
      const arr = match![2];
      phpLines.push(`foreach ($${arr} as $${v}) {`);
      continue;
    }

    if (line.match(/^Next(\s+\w+)?/i)) {
      phpLines.push(`}`);
      continue;
    }
    
    // Function / Sub
    if (line.match(/^(Function|Sub)\s+(\w+)\s*\((.*)\)/i)) {
       const match = line.match(/^(Function|Sub)\s+(\w+)\s*\((.*)\)/i);
       const type = match![1];
       const name = match![2];
       const args = match![3].split(',').map(a => `$${a.trim().replace(/^ByVal\s+|ByRef\s+/i, '')}`).join(', ');
       phpLines.push(`function ${name}(${args}) {`);
       continue;
    }
    
    if (line.match(/^(Function|Sub)\s+(\w+)/i)) {
       const match = line.match(/^(Function|Sub)\s+(\w+)/i);
       const type = match![1];
       const name = match![2];
       phpLines.push(`function ${name}() {`);
       continue;
    }
    
    if (line.match(/^End\s+(Function|Sub)/i)) {
       phpLines.push(`}`);
       continue;
    }

    // On Error Resume Next
    if (line.match(/^On\s+Error\s+Resume\s+Next/i)) {
       warnings.push({ line: i+1, message: "On Error Resume Next detected. Error suppression requires try/catch block mapping.", construct: "Error Handling" });
       phpLines.push(`// MANUAL_REVIEW_REQUIRED: On Error Resume Next`);
       continue;
    }

    // Standard variable assignment: X = Y
    if (line.match(/^(\w+)\s*=\s*(.*)/)) {
       const match = line.match(/^(\w+)\s*=\s*(.*)/);
       if (match![1].toLowerCase() !== 'response' && match![1].toLowerCase() !== 'request' && match![1].toLowerCase() !== 'session' && match![1].toLowerCase() !== 'application') {
           phpLines.push(`$${match![1]} = ${translateExpression(match![2], warnings)};`);
           continue;
       }
    }

    // Method calls like: obj.Method arg1, arg2
    if (line.match(/^(\w+\.\w+)\s+(.*)/) && !line.includes('=')) {
       const match = line.match(/^(\w+\.\w+)\s+(.*)/);
       const method = match![1].replace('.', '->');
       const args = match![2].split(',').map(a => translateExpression(a.trim(), warnings)).join(', ');
       phpLines.push(`$${method.split('->')[0]}->${method.split('->')[1]}(${args});`);
       continue;
    }
    
    // Call Subroutine
    if (line.match(/^Call\s+(\w+)\((.*)\)/i)) {
        const match = line.match(/^Call\s+(\w+)\((.*)\)/i);
        phpLines.push(`${match![1]}(${translateExpression(match![2], warnings)});`);
        continue;
    }

    // Generic fallback for unhandled line
    warnings.push({ line: i+1, message: `Could not translate statement: ${line}`, construct: "Unknown" });
    phpLines.push(`/* UNTRANSLATED: ${line} */`);
  }

  return phpLines.join('\n');
}

function translateExpression(expr: string, warnings: ConversionWarning[]): string {
  let e = expr.trim();
  
  // String concatenation & vs .
  e = e.replace(/\s+&\s+/g, ' . ');
  
  // Variables to PHP variables (ignoring functions and strings)
  // This is a naive regex, for a true compiler it needs tokenization
  e = e.replace(/(?<!["'\.])\b([a-zA-Z_]\w*)\b(?!\s*\()/g, (match) => {
    const reserved = ['true', 'false', 'null', 'and', 'or', 'not', 'mod'];
    if (reserved.includes(match.toLowerCase())) {
        if (match.toLowerCase() === 'and') return '&&';
        if (match.toLowerCase() === 'or') return '||';
        if (match.toLowerCase() === 'not') return '!';
        if (match.toLowerCase() === 'mod') return '%';
        return match.toLowerCase();
    }
    return `$${match}`;
  });

  // Request objects
  e = e.replace(/\$Request\.QueryString\(['"](.*?)['"]\)/gi, '$_GET["$1"]');
  e = e.replace(/\$Request\.Form\(['"](.*?)['"]\)/gi, '$_POST["$1"]');
  e = e.replace(/\$Request\.Cookies\(['"](.*?)['"]\)/gi, '$_COOKIE["$1"]');
  e = e.replace(/\$Session\(['"](.*?)['"]\)/gi, '$_SESSION["$1"]');
  e = e.replace(/\$Application\(['"](.*?)['"]\)/gi, '/* $_APP */ $GLOBALS["$1"]');

  // String literals '' to "" if they contain double quotes etc (VBS uses "" for escape)
  // Just keeping it simple for now

  // Not equals
  e = e.replace(/<>/g, '!=');

  return e;
}
