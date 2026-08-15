import { compileVBScript } from "./src/server/converter/compiler/vbsCompiler";
const code2 = `
Randomize
x = Int((2 * Rnd) + 1)
`;
console.log(compileVBScript(code2, []));
