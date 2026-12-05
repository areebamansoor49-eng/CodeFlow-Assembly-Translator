
#include "lexer.h"

#include <cctype>
#include <unordered_set>

using namespace std;

namespace {

const unordered_set<string> instructions = {
    "MOV", "ADD", "SUB", "MUL",
    "INC", "DEC", "CMP",
    "JMP", "JE", "JNE",
    "JL", "JG", "JLE", "JGE"
};

const unordered_set<string> registers = {
    "AX", "BX", "CX", "DX"
};

char upperChar(char c) {
    return static_cast<char>(
        toupper(static_cast<unsigned char>(c))
    );
}

string toUpper(const string& value) {
    string result = value;

    for (char& c : result) {
        c = upperChar(c);
    }

    return result;
}

} // namespace

bool Lexer::isIdentifierStart(char c) const {
    return isalpha(static_cast<unsigned char>(c)) || c == '_';
}

bool Lexer::isIdentifierChar(char c) const {
    return isalnum(static_cast<unsigned char>(c)) || c == '_';
}

bool Lexer::isValidNumber(const string& value) const {
    if (value.empty()) {
        return false;
    }

    size_t start = 0;

    if (value[start] == '+' || value[start] == '-') {
        start++;
    }

    if (start >= value.size()) {
        return false;
    }

    // Hexadecimal: 0xFF
    if (start + 2 <= value.size() &&
        value[start] == '0' &&
        (value[start + 1] == 'x' || value[start + 1] == 'X')) {

        start += 2;

        if (start >= value.size()) {
            return false;
        }

        for (; start < value.size(); start++) {
            if (!isxdigit(static_cast<unsigned char>(value[start]))) {
                return false;
            }
        }

        return true;
    }

    // Binary: 0b1010
    if (start + 2 <= value.size() &&
        value[start] == '0' &&
        (value[start + 1] == 'b' || value[start + 1] == 'B')) {

        start += 2;

        if (start >= value.size()) {
            return false;
        }

        for (; start < value.size(); start++) {
            if (value[start] != '0' && value[start] != '1') {
                return false;
            }
        }

        return true;
    }

    // Decimal
    for (; start < value.size(); start++) {
        if (!isdigit(static_cast<unsigned char>(value[start]))) {
            return false;
        }
    }

    return true;
}

TokenType Lexer::classifyIdentifier(const string& value) const {
    string normalized = toUpper(value);

    if (instructions.count(normalized)) {
        return TokenType::INSTRUCTION;
    }

    if (registers.count(normalized)) {
        return TokenType::REGISTER;
    }

    // Identifiers are treated as labels.
    // This also supports forward label references.
    return TokenType::LABEL;
}

vector<Token> Lexer::tokenize(const string& source) {
    tokens.clear();

    size_t i = 0;
    int line = 1;
    int column = 1;

    while (i < source.size()) {
        char current = source[i];

        // Handle Windows and Unix newlines
        if (current == '\r' || current == '\n') {
            if (current == '\r' &&
                i + 1 < source.size() &&
                source[i + 1] == '\n') {
                i++;
            }

            i++;
            line++;
            column = 1;
            continue;
        }

        // Skip whitespace
        if (isspace(static_cast<unsigned char>(current))) {
            i++;
            column++;
            continue;
        }

        // Skip semicolon comments
        if (current == ';') {
            while (i < source.size() &&
                   source[i] != '\n' &&
                   source[i] != '\r') {
                i++;
                column++;
            }

            continue;
        }

        int startColumn = column;

        // Comma
        if (current == ',') {
            tokens.push_back({
                TokenType::COMMA,
                ",",
                line,
                startColumn
            });

            i++;
            column++;
            continue;
        }

        // Identifier or label
        if (isIdentifierStart(current)) {
            size_t start = i;

            while (i < source.size() &&
                   isIdentifierChar(source[i])) {
                i++;
                column++;
            }

            string lexeme = source.substr(start, i - start);

            TokenType type;

            // Label declaration: LOOP1:
            if (i < source.size() && source[i] == ':') {
                lexeme += ':';
                i++;
                column++;

                type = TokenType::LABEL;
            } else {
                type = classifyIdentifier(lexeme);
            }

            tokens.push_back({
                type,
                lexeme,
                line,
                startColumn
            });

            continue;
        }

        // Signed or unsigned number
        if (isdigit(static_cast<unsigned char>(current)) ||
            ((current == '+' || current == '-') &&
             i + 1 < source.size() &&
             isdigit(static_cast<unsigned char>(source[i + 1])))) {

            size_t start = i;

            if (current == '+' || current == '-') {
                i++;
                column++;
            }

            // Consume alphanumeric characters to detect malformed
            // constants such as 12ABC or 0b102.
            while (i < source.size() &&
                   isalnum(static_cast<unsigned char>(source[i]))) {
                i++;
                column++;
            }

            string lexeme = source.substr(start, i - start);

            TokenType type = isValidNumber(lexeme)
                ? TokenType::NUMBER
                : TokenType::INVALID;

            tokens.push_back({
                type,
                lexeme,
                line,
                startColumn
            });

            continue;
        }

        // Unknown character
        tokens.push_back({
            TokenType::INVALID,
            string(1, current),
            line,
            startColumn
        });

        i++;
        column++;
    }

    return tokens;
}

string tokenTypeToString(TokenType type) {
    switch (type) {
        case TokenType::INSTRUCTION:
            return "INSTRUCTION";

        case TokenType::REGISTER:
            return "REGISTER";

        case TokenType::NUMBER:
            return "NUMBER";

        case TokenType::LABEL:
            return "LABEL";

        case TokenType::COMMA:
            return "COMMA";

        case TokenType::INVALID:
            return "INVALID";

        default:
            return "UNKNOWN";
    }
}
