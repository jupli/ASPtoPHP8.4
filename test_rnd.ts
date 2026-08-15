import { compileVBScript } from "./src/server/converter/compiler/vbsCompiler";

const code1 = `
Randomize
x = Rnd
`;
const php1 = compileVBScript(code1, []);
console.log(php1);
