// Vitest/Vite carregam arquivos como texto com o sufixo ?raw
declare module '*?raw' {
  const conteudo: string;
  export default conteudo;
}
