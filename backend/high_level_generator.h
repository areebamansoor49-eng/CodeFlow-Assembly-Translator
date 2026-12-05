#ifndef HIGH_LEVEL_GENERATOR_H
#define HIGH_LEVEL_GENERATOR_H

#include "tac_generator.h"
#include <string>
#include <vector>

struct HighLevelResult {
    bool valid;
    std::vector<std::string> code;
};

class HighLevelGenerator {
public:
    HighLevelResult generate(const TACResult& tacResult);

private:
    std::string invertCondition(const std::string& condition) const;
    std::string formatStatement(const Quadruple& q) const;

    int findLabel(
        const std::vector<Quadruple>& quadruples,
        const std::string& label,
        int start
    ) const;

    std::string indent(int level) const;
};

#endif