import { compileVBScript } from "./src/server/converter/compiler/vbsCompiler";

const code = `
value = object.child.property
Response.Write "Done"
`;
let warnings: any[] = [];
console.log(compileVBScript(code, warnings));
