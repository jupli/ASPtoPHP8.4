export interface FileAnalysis {
  path: string;
  type: "ASP" | "INC" | "HTML" | "UNKNOWN";
  includes: string[];
  constructs: Record<string, number>;
  complexity: number;
  encoding?: string;
  status?: string;
  byteLength?: number;
  lineCount?: number;
}

export interface ProjectAnalysis {
  totalFiles: number;
  aspFiles: number;
  includeFiles: number;
  totalIncludes: number;
  fileAnalyses: FileAnalysis[];
}

export function parseAspProject(files: any[]): ProjectAnalysis {
  const analysis: ProjectAnalysis = {
    totalFiles: files.length,
    aspFiles: 0,
    includeFiles: 0,
    totalIncludes: 0,
    fileAnalyses: []
  };

  for (const file of files) {
    const ext = file.path.toLowerCase().split('.').pop();
    const type = ext === 'asp' ? 'ASP' : (ext === 'inc' ? 'INC' : (ext === 'html' ? 'HTML' : 'UNKNOWN'));
    
    if (type === 'ASP') analysis.aspFiles++;
    if (type === 'INC') analysis.includeFiles++;

    const includes: string[] = [];
    const includeRegex = /<!--\s*#include\s+(file|virtual)\s*=\s*"([^"]+)"\s*-->/gi;
    let match;
    while ((match = includeRegex.exec(file.content)) !== null) {
      includes.push(match[2]);
    }
    
    analysis.totalIncludes += includes.length;

    // Simple construct detection
    const constructs: Record<string, number> = {
      'response.write': (file.content.match(/Response\.Write/gi) || []).length,
      'request.querystring': (file.content.match(/Request\.QueryString/gi) || []).length,
      'request.form': (file.content.match(/Request\.Form/gi) || []).length,
      'server.createobject': (file.content.match(/Server\.CreateObject/gi) || []).length,
      'adodb.connection': (file.content.match(/ADODB\.Connection/gi) || []).length,
      'adodb.recordset': (file.content.match(/ADODB\.Recordset/gi) || []).length,
      'inline_echo': (file.content.match(/<%=/g) || []).length,
      'if_statement': (file.content.match(/\bIf\s+.*\s+Then\b/gi) || []).length,
      'for_loop': (file.content.match(/\bFor\s+\w+\s*=/gi) || []).length,
      'on_error_resume_next': (file.content.match(/On\s+Error\s+Resume\s+Next/gi) || []).length,
    };

    const complexity = Object.values(constructs).reduce((a, b) => a + b, 0);
    const lineCount = file.content ? file.content.split(/\r\n|\r|\n/).length : 0;

    analysis.fileAnalyses.push({
      path: file.path,
      type,
      includes,
      constructs,
      complexity,
      encoding: file.encoding,
      status: file.status,
      byteLength: file.byteLength,
      lineCount: lineCount
    });
  }

  return analysis;
}
