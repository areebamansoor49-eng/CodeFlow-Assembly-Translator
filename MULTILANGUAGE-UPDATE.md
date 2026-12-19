# CodeFlow Multi-Language Update

## Implemented
- Introductory dashboard with learning hub and video-library entry point.
- Responsive dashboard layouts for desktop, tablet and mobile.
- Language modes: Assembly, C, C#, Java, JavaScript, TypeScript, Python and C++.
- Python and C++ are analysis-only modes (language-aware tokenization and basic structural diagnostics). They do not generate TAC or translated output.
- Assembly retains the original C++ compiler pipeline.

## Run locally
```bash
npm start
```
Open http://localhost:3000.

## Scope note
The additional language modes are educational lexical/heuristic structural analyzers, not full language compilers or standards-compliant parsers. TAC and high-level generation remain Assembly-only.

## Multi-page navigation update

The frontend now has separate page routes:
- `/` — Dashboard
- `/workspace.html` — Code Workspace (editor, compiler pipeline, analysis results)
- `/about.html` — About CodeFlow and language capability overview

