# Third-party notices

Kavach's own code is licensed under [MIT](project/LICENSE). Dependencies and bundled fonts retain their own licenses. The table records the main runtime dependencies from the Python and web package manifests; transitive packages carry additional notices in their distributions.

## Python runtime dependencies

| Package | License | Upstream |
| --- | --- | --- |
| Pydantic | MIT | [pydantic/pydantic](https://github.com/pydantic/pydantic) |
| PyYAML | MIT | [yaml/pyyaml](https://github.com/yaml/pyyaml) |
| HTTPX | BSD-3-Clause | [encode/httpx](https://github.com/encode/httpx) |
| FastAPI | MIT | [fastapi/fastapi](https://github.com/fastapi/fastapi) |
| Uvicorn | BSD-3-Clause | [Kludex/uvicorn](https://github.com/Kludex/uvicorn) |
| OpenAI Python SDK | Apache-2.0 | [openai/openai-python](https://github.com/openai/openai-python) |
| OpenAI Agents SDK | MIT | [openai/openai-agents-python](https://github.com/openai/openai-agents-python) |
| MCP Python SDK | MIT | [modelcontextprotocol/python-sdk](https://github.com/modelcontextprotocol/python-sdk) |

Source: [Python dependencies](project/pyproject.toml). The web server, OpenAI and MCP packages are optional extras.

## Browser dependencies and fonts

| Package or asset | License | Upstream |
| --- | --- | --- |
| React and React DOM | MIT | [facebook/react](https://github.com/facebook/react) |
| React Router | MIT | [remix-run/react-router](https://github.com/remix-run/react-router) |
| Tailwind CSS | MIT | [tailwindlabs/tailwindcss](https://github.com/tailwindlabs/tailwindcss) |
| Vite | MIT | [vitejs/vite](https://github.com/vitejs/vite) |
| Three.js | MIT | [mrdoob/three.js](https://github.com/mrdoob/three.js) |
| postprocessing | Zlib | [pmndrs/postprocessing](https://github.com/pmndrs/postprocessing) |
| GSAP and its React integration | GSAP standard license | [License terms](https://gsap.com/standard-license/) |
| Lenis | MIT | [darkroomengineering/lenis](https://github.com/darkroomengineering/lenis) |
| Lucide React | ISC | [lucide-icons/lucide](https://github.com/lucide-icons/lucide) |
| Inter | SIL Open Font License 1.1 | [Fontsource Inter](https://fontsource.org/fonts/inter) |
| Geist Mono | SIL Open Font License 1.1 | [Fontsource Geist Mono](https://fontsource.org/fonts/geist-mono) |
| Cal Sans | SIL Open Font License 1.1 | [Fontsource Cal Sans](https://fontsource.org/fonts/cal-sans) |
| Tiro Devanagari Hindi | SIL Open Font License 1.1 | [Fontsource Tiro Devanagari Hindi](https://fontsource.org/fonts/tiro-devanagari-hindi) |

Sources: [dashboard dependencies](project/frontend/package.json), [landing dependencies](landing/package.json), [font imports](landing/src/styles/base.css).

The armor models and rendered feature icons are built by [the repository's Blender scripts](landing/blender/). The README hero is a PNG copy of [the site's existing Open Graph image](landing/public/og.jpg).
