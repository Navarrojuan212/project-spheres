// Vault de ejemplo: aqui no van notas reales.
const D = { notas: [], pares: [], reglas: [] };
[['Proyecto A', '', 14], ['Proyecto A', 'Decisiones', 30], ['Proyecto A', 'Pruebas', 12], ['Proyecto B', '', 19], ['Proyecto C', '', 16], ['Ideas', '', 6]]
  .forEach(([raiz, sub, n], g) => {
    const ini = D.notas.length;
    for (let i = 0; i < n; i++) {
      const nombre = `Nota ${g}-${i}`, id = [raiz, sub, nombre + '.md'].filter(Boolean).join('/');
      D.notas.push({ id, nombre, props: {}, resumen: 'Resumen de ejemplo de la nota.' });
      if (i) D.pares.push([id, D.notas[ini + ((i * 7) % i)].id], [id, D.notas[ini + Math.floor(i / 3)].id]);
      if (ini && i % 5 === 0) D.pares.push([id, D.notas[(i * 11) % ini].id]);
    }
  });
