#include "lexer.h"
#include "parser.h"
#include "tac_generator.h"

#include <iostream>
#include <string>

void runTest(
    const std::string& title,
    const std::string& source
) {
    std::cout << "\n========================================\n";
    std::cout << title << "\n";
    std::cout << "========================================\n";

    Lexer lexer;
    Parser parser;
    TACGenerator generator;

    std::vector<Token> tokens = lexer.tokenize(source);

    ParseResult parseResult = parser.parse(tokens);

    if (!parseResult.valid) {
        std::cout << "Parser errors found. TAC cannot be generated.\n";

        for (const SyntaxError& error : parseResult.errors) {
            std::cout << "ERROR: " << error.message
                      << " | Line: " << error.line << "\n";
        }

        return;
    }

    TACResult tacResult = generator.generate(parseResult);

    if (!tacResult.valid) {
        std::cout << "TAC generation failed.\n";

        for (const TACError& error : tacResult.errors) {
            std::cout << "ERROR: " << error.message
                      << " | Line: " << error.line << "\n";
        }

        return;
    }

    std::cout << "Status: SUCCESS\n";
    std::cout << "\nGenerated TAC:\n";

    int index = 1;

    for (const Quadruple& q : tacResult.quadruples) {
        std::cout << index++ << ". "
                  << generator.formatQuadruple(q) << "\n";
    }
}

int main() {

    runTest(
        "TEST 1: BASIC ASSIGNMENTS",
        "MOV AX, 5\n"
        "MOV BX, 10\n"
    );

    runTest(
        "TEST 2: ARITHMETIC OPERATIONS",
        "MOV AX, 5\n"
        "MOV BX, 10\n"
        "ADD AX, BX\n"
        "SUB AX, 2\n"
        "MUL AX, BX\n"
        "INC AX\n"
        "DEC BX\n"
    );

    runTest(
        "TEST 3: CMP WITH CONDITIONAL JUMP",
        "CMP AX, BX\n"
        "JL LOOP1\n"
        "LOOP1:\n"
    );

    runTest(
        "TEST 4: WHILE LOOP PATTERN",
        "LOOP1:\n"
        "CMP AX, BX\n"
        "JGE DONE\n"
        "INC AX\n"
        "JMP LOOP1\n"
        "DONE:\n"
    );

    runTest(
        "TEST 5: UNCONDITIONAL JUMP",
        "JMP FINISH\n"
        "FINISH:\n"
    );

    runTest(
        "TEST 6: CONDITIONAL JUMP WITHOUT CMP",
        "JL LOOP1\n"
        "LOOP1:\n"
    );

    return 0;
}