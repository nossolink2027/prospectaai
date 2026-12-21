/* Tira o texto de um PDF no próprio navegador (o arquivo não sobe para o servidor; só o texto). */
window.LerPDF = (() => {
  const MAX_MB = 30, MAX_PAG = 80;
  let lib;
  const carrega = async () => {
    if (lib) return lib;
    lib = await import('/js/pdfjs/pdf.min.mjs');
    lib.GlobalWorkerOptions.workerSrc = '/js/pdfjs/pdf.worker.min.mjs';
    return lib;
  };
  return async (arq, prog = () => {}) => {
    if (arq.size > MAX_MB * 1048576) throw Error(`O PDF passa de ${MAX_MB} MB.`);
    const pdfjs = await carrega();
    let doc;
    try { doc = await pdfjs.getDocument({ data: new Uint8Array(await arq.arrayBuffer()), isEvalSupported: false, disableFontFace: true }).promise; }
    catch (e) { throw Error(/password/i.test(e?.name || e?.message) ? 'Esse PDF tem senha. Tire a senha e envie de novo.' : 'Não consegui abrir esse PDF.'); }
    const total = Math.min(doc.numPages, MAX_PAG), partes = [];
    for (let p = 1; p <= total; p++) {
      prog(`Lendo a página ${p} de ${total}…`);
      const tc = await (await doc.getPage(p)).getTextContent();
      let linha = '', txt = '';
      for (const it of tc.items) { linha += it.str; if (it.hasEOL) { txt += linha.trim() + '\n'; linha = ''; } else linha += ' '; }
      partes.push((txt + linha).replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim());
    }
    return partes.join('\n\n');
  };
})();
