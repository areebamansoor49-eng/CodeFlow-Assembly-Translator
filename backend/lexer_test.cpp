
#include "lexer.h"

#include <iostream>
#include <string>
#include <vector>

using namespace std;

int main() {
    string source = R"(
; CodeFlow Lexer Test

MOV AX, 5
MOV BX, 0x10
ADD AX, BX
INC AX

LOOP1:
CMP AX, BX
JL LOOP1

MOV CX, 0b1010
MOV DX, 25
ADD AX, @
)";

    Lexer lexer;

    vector<Token> tokens = lexer.tokenize(source);

    cout << "\n";
    cout << "============================================\n";
    cout << "          CODEFLOW LEXICAL ANALYZER\n";
    cout << "============================================\n\n";

    cout << "TOKEN TABLE\n\n";

    cout << "------------------------------------------------------\n";
    cout << "LEXEME          TYPE                 LINE    COLUMN\n";
    cout << "------------------------------------------------------\n";

    for (const Token& token : tokens) {
        cout << token.lexeme;

        cout << string(
            token.lexeme.size() < 16
                ? 16 - token.lexeme.size()
                : 1,
            ' '
        );

        cout << tokenTypeToString(token.type);

        cout << string(
            tokenTypeToString(token.type).size() < 21
                ? 21 - tokenTypeToString(token.type).size()
                : 1,
            ' '
        );

        cout << token.line << "\t" << token.column << "\n";
    }

    cout << "------------------------------------------------------\n";

    int invalidCount = 0;

    for (const Token& token : tokens) {
        if (token.type == TokenType::INVALID) {
            invalidCount++;

            cout << "\nLEXICAL ERROR: Invalid token '"
                 << token.lexeme
                 << "' at line "
                 << token.line
                 << ", column "
                 << token.column
                 << "\n";
        }
    }

    cout << "\nTotal Tokens: " << tokens.size();
    cout << "\nInvalid Tokens: " << invalidCount;

    cout << "\n\n============================================\n";

    return 0;
}
