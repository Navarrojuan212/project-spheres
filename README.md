# Project Spheres

Explore your notes as a 3D graph where every project has its own space.

![3D graph with four separate projects](images/screenshot.png)

*[Español más abajo](#español)*

- **Projects stay apart.** Each top-level folder of the vault is a project, and projects never overlap.
- **Your graph settings apply.** It uses your theme colors and the color groups, node size and line thickness of the core graph.
- **One project or all.** Pick a project from the menu; the choice is remembered.
- **Color legend.** With a project selected, it shows what each color means.
- **Private.** No network use, and your notes are never modified. The layout is remembered on each device, without note names, so the graph opens faster next time.

Works on desktop and mobile.

## Use

Select the **3D graph** icon in the ribbon, or run **Project Spheres: Open** from the command palette.

| Gesture | Effect |
|---|---|
| Drag the background | Rotate |
| `Shift` or right button + drag | Pan |
| Wheel | Zoom towards the pointer |
| Hover a note | Highlight its links |
| Drag a note | Move it |
| Click a note (`Ctrl`/`Cmd`: to the side) | Open it |
| Double-click the background | Show everything |

On a phone or tablet:

| Gesture | Effect |
|---|---|
| Drag with one finger | Rotate |
| Pinch | Zoom |
| Drag with two fingers | Pan |
| Tap a note | Highlight its links |
| Tap it again | Open it |
| Double-tap the background | Show everything |

## Color legend

The colors come from the color groups of the core graph view. To explain them, add a note called `_Colors.md` (or `_Colores.md`) to the project folder with a table like this:

```markdown
| Color | Query | Meaning |
|---|---|---|
| #e5989b | tag:#decision | Decisions |
| #8ecae6 | path:Tests | Tests |
```

Only colors that appear in the graph are listed.

![One project with its color legend](images/legend.png)

## Manual installation

Copy `main.js`, `manifest.json` and `styles.css` from the latest release to `<vault>/.obsidian/plugins/project-spheres/`, then restart the app and turn the plugin on in **Settings → Community plugins**.

## Development

`main.js` is the hand-written source; there is no build step. Open `prueba.html` in a browser to try it with an invented vault.

---

## Español

Explora tus notas en un grafo 3D donde cada proyecto tiene su propio espacio.

- **Proyectos separados.** Cada carpeta principal de la bóveda es un proyecto, y nunca se tocan.
- **Usa tus ajustes del grafo:** colores del tema, grupos de color, tamaño de punto y grosor de línea.
- **Un proyecto o todos,** desde el menú de arriba.
- **Leyenda de colores,** tomada de la nota `_Colores.md` de cada proyecto (tabla de color, consulta y significado, como la de arriba).
- **Privado:** no usa internet ni modifica tus notas. Cada dispositivo recuerda las posiciones, sin nombres de notas, para abrir más rápido.

Funciona en computador y en celular: un dedo gira, dos dedos acercan y desplazan, un toque resalta una nota y otro toque la abre. Ábrelo con el icono **Grafo 3D** o con **Project Spheres: Abrir** en la paleta de comandos.

## License

[MIT](LICENSE)
