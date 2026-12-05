#ifndef TAC_GENERATOR_H
#define TAC_GENERATOR_H

#include "parser.h"
#include <string>
#include <vector>

struct Quadruple {
    std::string op;
    std::string arg1;
    std::string arg2;
    std::string result;
    int line;
};

struct TACError {
    std::string message;
    int line;
};

struct TACResult {
    bool valid;
    std::vector<Quadruple> quadruples;
    std::vector<TACError> errors;
};

class TACGenerator {
public:
    TACResult generate(const ParseResult& parseResult);
    std::string formatQuadruple(const Quadruple& q) const;
    std::vector<std::string> getFormattedTAC(const TACResult& result) const;

private:
    std::string normalize(const std::string& value) const;
    bool isConditionalJump(const std::string& opcode) const;
    std::string getConditionOperator(const std::string& opcode) const;

    void addQuadruple(
        TACResult& result,
        const std::string& op,
        const std::string& arg1,
        const std::string& arg2,
        const std::string& destination,
        int line
    );
};

#endif