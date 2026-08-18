# Validação V6.3 — Leitura Pro

- `js/app.js`: sintaxe JavaScript validada com `node --check`.
- `sw.js`: sintaxe JavaScript validada com `node --check`.
- `manifest.webmanifest`: JSON validado.
- Cache do Service Worker atualizado para `meuleitor-v6.3.0-leitura-pro`.
- URLs de assets atualizadas para `v=6.3.0`.
- Base IndexedDB não foi alterada, preservando livros/progresso/notas existentes.
- Screen Wake Lock é solicitado apenas enquanto um livro está aberto e a app está visível; é libertado ao fechar o leitor e solicitado novamente ao regressar ao primeiro plano.

A validação final do Wake Lock e da extração de PDF depende do Safari/WebKit e do PDF concreto no iPhone.
