
#ifndef PARSER_H
#define PARSER_H

#include "lexer.h"

#include <string>
#include <vector>

struct Instruction {
    std::string label;
    std::string opcode;
    std::vector<Token> operands;
    int line;
};

struct SyntaxError {
    std::string message;
    int line;
    int column;
};

struct ParseResult {
    bool valid;
    std::vector<Instruction> instructions;
    std::vector<SyntaxError> errors;
};

class Parser {
public:
    ParseResult parse(const std::vector<Token>& tokens);

private:
    bool isRegister(const Token& token) const;
    bool isValue(const Token& token) const;
    bool isLabel(const Token& token) const;

    void validateInstruction(
        const Instruction& instruction,
        ParseResult& result
    );

    void addError(
        ParseResult& result,
        const std::string& message,
        int line,
        int column
    );
};

#endif
