
#ifndef LEXER_H
#define LEXER_H

#include <string>
#include <vector>

enum class TokenType {
    INSTRUCTION,
    REGISTER,
    NUMBER,
    LABEL,
    COMMA,
    INVALID
};

struct Token {
    TokenType type;
    std::string lexeme;
    int line;
    int column;
};

class Lexer {
public:
    std::vector<Token> tokenize(const std::string& source);

private:
    bool isIdentifierStart(char c) const;
    bool isIdentifierChar(char c) const;
    bool isValidNumber(const std::string& value) const;

    TokenType classifyIdentifier(const std::string& value) const;

    std::vector<Token> tokens;
};

std::string tokenTypeToString(TokenType type);

#endif
