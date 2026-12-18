
(() => {
    "use strict";

    const guides = {
        assembly: {
            title: "Assembly Quick Guide",
            syntax: "MOV AX, 5\nADD AX, 3\nCMP AX, 8\nJE DONE\nDONE:",
            concepts: [
                "MOV copies a value into a register.",
                "ADD, SUB and MUL perform arithmetic operations.",
                "CMP compares values before conditional jumps.",
                "Labels are jump targets; comments begin with semicolons."
            ],
            note: "Assembly uses the original C++ compiler pipeline. Supported instructions are an educational subset, not full x86."
        },
        c: {
            title: "C Quick Guide",
            syntax: "int total = 10;\nint count = 2;\ntotal = total + count;\nprintf(\"%d\", total);",
            concepts: [
                "Variables are declared with data types.",
                "Statements usually end with semicolons.",
                "Braces group functions and control-flow blocks.",
                "printf is commonly used for output."
            ],
            note: "C mode supports selected lexical patterns and educational Python translation."
        },
        cpp: {
            title: "C++ Quick Guide",
            syntax: "int total = 10;\ntotal += 2;\nstd::cout << total << std::endl;",
            concepts: [
                "C++ supports object-oriented and procedural programming.",
                "Variables use types such as int and double.",
                "Braces group functions and control-flow blocks.",
                "std::cout is commonly used for output."
            ],
            note: "This mode analyzes a supported C++ subset, not the complete language."
        },
        csharp: {
            title: "C# Quick Guide",
            syntax: "int total = 10;\nint count = 2;\ntotal = total + count;\nConsole.WriteLine(total);",
            concepts: [
                "C# is a statically typed language.",
                "Classes and methods are grouped with braces.",
                "Statements commonly end with semicolons.",
                "Console.WriteLine displays output."
            ],
            note: "The analyzer recognizes selected C# constructs."
        },
        java: {
            title: "Java Quick Guide",
            syntax: "int total = 10;\nint count = 2;\ntotal = total + count;\nSystem.out.println(total);",
            concepts: [
                "Java programs are organized into classes.",
                "Methods declare parameter and return types.",
                "Statements commonly end with semicolons.",
                "System.out.println prints output."
            ],
            note: "Java mode performs limited structural analysis and educational translation."
        },
        javascript: {
            title: "JavaScript Quick Guide",
            syntax: "const first = 10;\nconst second = 20;\nconst total = first + second;\nconsole.log(total);",
            concepts: [
                "Use const for bindings that are not reassigned.",
                "Use let for values that may change.",
                "Functions can use regular or arrow syntax.",
                "console.log displays output."
            ],
            note: "JavaScript mode analyzes selected language patterns; it is not a JavaScript runtime."
        },
        typescript: {
            title: "TypeScript Quick Guide",
            syntax: "const first: number = 10;\nconst second: number = 20;\nconst total: number = first + second;\nconsole.log(total);",
            concepts: [
                "Type annotations describe variable types.",
                "Interfaces describe object structures.",
                "Most JavaScript expressions remain valid TypeScript.",
                "Type information is checked during development."
            ],
            note: "TypeScript mode recognizes selected patterns, not the complete language."
        },
        python: {
            title: "Python Quick Guide",
            syntax: "total = 10\ntotal += 2\nprint(total)",
            concepts: [
                "Indentation defines code blocks.",
                "Variables do not need explicit type declarations.",
                "def declares a function.",
                "Comments begin with #."
            ],
            note: "Python mode performs token and structural checks; it does not execute the program."
        }
    };

    const escapeHTML = value =>
        String(value).replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);

    function renderGuide() {
        const select = document.getElementById("languageSelect");
        const card = document.querySelector(".info-card");

        if (!select || !card) return;

        const guide = guides[select.value] || guides.assembly;

        let detail = document.getElementById("guideDetail");

        if (!detail) {
            detail = document.createElement("div");
            detail.id = "guideDetail";
            detail.className = "guide-detail";

            const note = card.querySelector(".guide-note");
            card.insertBefore(detail, note || null);
        }

        detail.innerHTML = `
            <div class="guide-detail-heading">
                ${escapeHTML(guide.title)}
            </div>

            <div class="guide-code-label">QUICK SYNTAX</div>

            <pre class="guide-code">${escapeHTML(guide.syntax)}</pre>

            <div class="guide-code-label guide-concepts-label">
                KEY CONCEPTS
            </div>

            <ul class="guide-concepts">
                ${guide.concepts.map(item =>
                    `<li>${escapeHTML(item)}</li>`
                ).join("")}
            </ul>
        `;

        const note = card.querySelector("#guideNoteText");

        if (note) {
            note.textContent = guide.note;
        }
    }

    document.addEventListener("DOMContentLoaded", () => {
        const select = document.getElementById("languageSelect");

        renderGuide();

        if (select) {
            select.addEventListener("change", renderGuide);
        }
    });
})();
