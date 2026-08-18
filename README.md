# MeuLeitor Scholar PWA 6.3 — Leitura Pro

Leitor pessoal instalável no iPhone como PWA, concebido para PDF, DOCX e EPUB.

## Funcionalidades principais

- biblioteca local com capas e progresso;
- PDF, DOCX refluível e EPUB;
- continuar a ler, favoritos, categorias e etiquetas;
- notas e destaques;
- pesquisa literal/inteligente na biblioteca;
- modo Scholar extrativo e verificável;
- OCR local de páginas PDF através de Tesseract.js;
- leitura em voz alta com seleção automática da melhor voz disponível, perfis Natural/Audiobook/Calmo/Claro, velocidade, tom, pausas naturais, pausa/retoma e temporizador;
- avanço automático de página na leitura PDF;
- estatísticas e objetivo diário;
- backup/restauro ZIP;
- PIN local;
- Service Worker e instalação no ecrã principal;
- sem Xcode, TestFlight ou assinatura de 7 dias.

## Primeira abertura

A primeira abertura deve ser feita com Internet, porque as dependências Web são carregadas e o Service Worker tenta guardá-las para utilização offline. O OCR pode necessitar de Internet na primeira utilização para obter componentes/modelos.

## Privacidade

Os livros são guardados no armazenamento local do browser/PWA. O site alojado no GitHub Pages contém apenas o código da aplicação.

## Instalação

Começa por `00_LEIA_ME_PRIMEIRO.md` e depois segue `TUTORIAL_COMPLETO_INSTALACAO_IPHONE.md`.
