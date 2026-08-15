export enum TokenType {
    Keyword,
    Identifier,
    String,
    Number,
    Symbol,
    Newline,
    Comment,
    InlineHtml,
    EOF
}

export interface Token {
    type: TokenType;
    value: string;
    line: number;
    col: number;
}

const KEYWORDS = new Set([
    "select", "case", "end", "else", "elseif", "if", "then", "for", "next", "to", "step", "do", "loop", 
    "while", "until", "sub", "function", "randomize", "dim", "set", "call", "on", "error", "resume", 
    "each", "in", "and", "or", "not", "xor", "eqv", "imp", "is", "mod", "true", "false", "null", "nothing", "empty"
]);

export class Lexer {
    private source: string;
    private pos: number = 0;
    private line: number = 1;
    private col: number = 1;
    private isAsp: boolean;

    constructor(source: string, isAsp: boolean = false) {
        this.source = source;
        this.isAsp = isAsp;
    }

    private advance(): string {
        const char = this.source[this.pos++];
        if (char === '\n') {
            this.line++;
            this.col = 1;
        } else {
            this.col++;
        }
        return char;
    }

    private peek(): string {
        return this.pos < this.source.length ? this.source[this.pos] : '';
    }

    private peekNext(): string {
        return this.pos + 1 < this.source.length ? this.source[this.pos + 1] : '';
    }

    public tokenize(): Token[] {
        const tokens: Token[] = [];
        let inVbBlock = !this.isAsp; // If ASP, start in HTML. If pure VBS, start in VBS.

        let lastPos = -1;
        let stalledCount = 0;

        while (this.pos < this.source.length) {
            // Anti-infinite loop guard
            if (this.pos === lastPos) {
                stalledCount++;
                if (stalledCount > 3) {
                    // Force advance 1 character to break potential freeze
                    this.advance();
                    stalledCount = 0;
                }
            } else {
                lastPos = this.pos;
                stalledCount = 0;
            }

            if (!inVbBlock) {
                const line = this.line;
                const col = this.col;
                let html = "";
                while (this.pos < this.source.length) {
                    if (this.peek() === '<' && this.peekNext() === '%') {
                        break;
                    }
                    html += this.advance();
                }
                if (html.length > 0) {
                    tokens.push({ type: TokenType.InlineHtml, value: html, line, col });
                }
                
                if (this.peek() === '<' && this.peekNext() === '%') {
                    this.advance(); // <
                    this.advance(); // %
                    inVbBlock = true;
                    // Handle <%@ Language=VBScript %>
                    if (this.peek() === '@') {
                        while (this.pos < this.source.length && !(this.peek() === '%' && this.peekNext() === '>')) {
                            this.advance();
                        }
                    }
                    // Treat opening tag as a statement separator conceptually
                    tokens.push({ type: TokenType.Newline, value: " ", line: this.line, col: this.col });
                }
                continue;
            }

            // In VBScript mode
            if (this.peek() === '%' && this.peekNext() === '>') {
                this.advance(); // %
                this.advance(); // >
                inVbBlock = false;
                // Treat closing tag as a statement separator conceptually
                tokens.push({ type: TokenType.Newline, value: " ", line: this.line, col: this.col });
                continue;
            }

            const char = this.peek();
            
            if (char === ' ' || char === '\t' || char === '\r') {
                this.advance();
                continue;
            }

            if (char === '\n' || char === ':') {
                const line = this.line;
                const col = this.col;
                this.advance();
                tokens.push({ type: TokenType.Newline, value: char, line, col });
                continue;
            }

            if (char === "'" || (char.toLowerCase() === 'r' && this.peekNext().toLowerCase() === 'e' && this.source.slice(this.pos, this.pos + 4).toLowerCase() === 'rem ')) {
                const line = this.line;
                const col = this.col;
                let comment = "";
                if (char === "'") {
                    this.advance();
                } else {
                    this.advance(); this.advance(); this.advance(); this.advance();
                }
                while (this.pos < this.source.length && this.peek() !== '\n' && this.peek() !== '\r' && !(this.peek() === '%' && this.peekNext() === '>')) {
                    comment += this.advance();
                }
                tokens.push({ type: TokenType.Comment, value: comment, line, col });
                continue;
            }

            if (char === '"') {
                const line = this.line;
                const col = this.col;
                this.advance();
                let str = "";
                while (this.pos < this.source.length) {
                    if (this.peek() === '"') {
                        this.advance();
                        if (this.peek() === '"') {
                            str += '"';
                            this.advance();
                        } else {
                            break;
                        }
                    } else {
                        str += this.advance();
                    }
                }
                tokens.push({ type: TokenType.String, value: str, line, col });
                continue;
            }

            if (/[a-zA-Z_]/.test(char)) {
                const line = this.line;
                const col = this.col;
                let id = "";
                while (this.pos < this.source.length && /[a-zA-Z0-9_]/.test(this.peek())) {
                    id += this.advance();
                }
                if (KEYWORDS.has(id.toLowerCase())) {
                    tokens.push({ type: TokenType.Keyword, value: id.toLowerCase(), line, col });
                } else {
                    tokens.push({ type: TokenType.Identifier, value: id, line, col });
                }
                continue;
            }

            if (/[0-9]/.test(char) || (char === '&' && this.peekNext().toLowerCase() === 'h')) {
                const line = this.line;
                const col = this.col;
                let num = "";
                if (char === '&') {
                    num += this.advance(); // &
                    num += this.advance(); // H or h
                    while (this.pos < this.source.length && /[0-9a-fA-F]/.test(this.peek())) {
                        num += this.advance();
                    }
                } else {
                    while (this.pos < this.source.length && /[0-9.]/.test(this.peek())) {
                        num += this.advance();
                    }
                }
                tokens.push({ type: TokenType.Number, value: num, line, col });
                continue;
            }

            const symbols = ["<>", "<=", ">=", "=", "<", ">", "+", "-", "*", "/", "\\", "^", "&", "(", ")", ",", "."];
            let matched = false;
            for (const sym of symbols) {
                if (this.source.substring(this.pos, this.pos + sym.length) === sym) {
                    const line = this.line;
                    const col = this.col;
                    for (let i = 0; i < sym.length; i++) this.advance();
                    tokens.push({ type: TokenType.Symbol, value: sym, line, col });
                    matched = true;
                    break;
                }
            }
            if (matched) continue;

            // Unknown char
            const line = this.line;
            const col = this.col;
            tokens.push({ type: TokenType.Symbol, value: this.advance(), line, col });
        }
        tokens.push({ type: TokenType.EOF, value: "", line: this.line, col: this.col });
        return tokens;
    }
}
