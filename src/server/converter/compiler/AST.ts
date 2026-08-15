import { Token } from "./Lexer";

export interface ASTNode {
    type: string;
    line?: number;
    col?: number;
}

export type ExpressionNode = 
    | IdentifierNode
    | MemberAccessNode
    | LiteralNode
    | ObjectCreationNode
    | MethodInvocationNode
    | RawExpressionNode;

export interface IdentifierNode extends ASTNode {
    type: "Identifier";
    name: string;
}

export interface MemberAccessNode extends ASTNode {
    type: "MemberAccess";
    object: ExpressionNode;
    member: string;
}

export interface LiteralNode extends ASTNode {
    type: "Literal";
    value: string;
    literalType: "String" | "Number" | "Boolean" | "Null";
}

export interface ObjectCreationNode extends ASTNode {
    type: "ObjectCreation";
    progId: string;
}

export interface MethodInvocationNode extends ASTNode {
    type: "MethodInvocation";
    object: ExpressionNode;
    method: string;
    arguments: ExpressionNode[];
}

export interface RawExpressionNode extends ASTNode {
    type: "RawExpression";
    tokens: Token[];
}

export interface ProgramNode extends ASTNode {
    type: "Program";
    statements: StatementNode[];
}

export type StatementNode = 
    | AssignmentStatement
    | MethodInvocationStatement
    | RandomizeStatement
    | SelectCaseStatement
    | UnknownStatement
    | CommentStatement
    | InlineHtmlStatement;

export interface AssignmentStatement extends ASTNode {
    type: "Assignment";
    target: ExpressionNode;
    value: ExpressionNode;
    isSet: boolean;
}

export interface MethodInvocationStatement extends ASTNode {
    type: "MethodInvocationStatement";
    invocation: MethodInvocationNode;
}

export interface InlineHtmlStatement extends ASTNode {
    type: "InlineHtml";
    html: string;
}

export interface CommentStatement extends ASTNode {
    type: "Comment";
    text: string;
}

export interface RandomizeStatement extends ASTNode {
    type: "Randomize";
    expression: Token[] | null;
}

export interface SelectCaseStatement extends ASTNode {
    type: "SelectCase";
    expression: Token[];
    cases: CaseClause[];
}

export interface CaseClause extends ASTNode {
    type: "Case";
    isElse: boolean;
    conditions: CaseCondition[]; // e.g., '1', '2 To 5', 'Is > 10'
    statements: StatementNode[];
}

export interface CaseCondition {
    type: "Value" | "Range" | "Is";
    value?: Token[];
    start?: Token[];
    end?: Token[];
    operator?: string;
}

export interface UnknownStatement extends ASTNode {
    type: "Unknown";
    rawLine: string;
    tokens: Token[];
}
