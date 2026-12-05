
#include "lexer.h"
#include "parser.h"

#include <iostream>
#include <string>

using namespace std;

void runTest(const string& title, const string& source) {
    Lexer lexer;
    Parser parser;

    vector<Token> tokens = lexer.tokenize(source);
    ParseResult result = parser.parse(tokens);

    cout << "\n========================================\n";
    cout << title << "\n";
    cout << "========================================\n";

    cout << "Status: "
         << (result.valid ? "VALID" : "INVALID")
         << "\n";

    cout << "Parsed instructions: "
         << result.instructions.size() << "\n";

    if (result.errors.empty()) {
        cout << "No syntax errors found.\n";
    }

    for (const SyntaxError& error : result.errors) {
        cout << "ERROR: " << error.message
             << " | Line: " << error.line
             << " | Column: " << error.column
             << "\n";
    }
}

int main() {

    runTest(
        "TEST 1: VALID ARITHMETIC",
        "MOV AX, 5\n"
        "MOV BX, 10\n"
        "ADD AX, BX\n"
        "INC AX\n"
    );

    runTest(
        "TEST 2: VALID WHILE LOOP",
        "LOOP1:\n"
        "CMP AX, BX\n"
        "JGE DONE\n"
        "INC AX\n"
        "JMP LOOP1\n"
        "DONE:\n"
    );

    runTest(
        "TEST 3: MISSING OPERAND",
        "MOV AX\n"
    );

    runTest(
        "TEST 4: UNDEFINED LABEL",
        "JMP NOWHERE\n"
    );

    runTest(
        "TEST 5: INVALID DESTINATION",
        "MOV 5, AX\n"
    );

    runTest(
        "TEST 6: DUPLICATE LABEL",
        "LOOP1:\n"
        "INC AX\n"
        "LOOP1:\n"
        "DEC AX\n"
    );

    runTest(
        "TEST 7: INVALID CHARACTER",
        "ADD AX, @\n"
    );

    runTest(
        "TEST 8: MISSING COMMA",
        "MOV AX 5\n"
    );

    runTest(
        "TEST 9: FORWARD LABEL REFERENCE",
        "JMP FINISH\n"
        "INC AX\n"
        "FINISH:\n"
    );

    return 0;
}
