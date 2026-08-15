import { ProgramNode, StatementNode, SelectCaseStatement, UnknownStatement, RandomizeStatement, CommentStatement } from "./AST";

export class SemanticAnalyzer {
    // Currently minimal semantic pass, we can add type checks or scopes later.
    public analyze(program: ProgramNode) {
        // Validation could happen here.
        // For example, checking if Select Case has a valid expression.
    }
}
