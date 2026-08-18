# MeuLeitor Scholar PWA 6.3 — Leitura Pro

## Correções principais

- Reconstrução mais inteligente do texto PDF para evitar palavras artificialmente separadas por espaços.
- Remoção de hifenização editorial no fim de linha quando a palavra continua na linha seguinte.
- Ao mudar de página PDF, o leitor volta automaticamente ao topo.
- Ao avançar/recuar em EPUB, o contentor do leitor também é reposicionado no topo.
- Enquanto um livro está aberto, a app solicita um Screen Wake Lock para impedir que o ecrã escureça/bloqueie por inatividade.
- O Wake Lock é pedido novamente quando a app volta ao primeiro plano.
- Biblioteca, progresso, notas e livros mantêm a mesma base de dados da V6.2.

## Nota sobre iPhone

O Screen Wake Lock funciona em Home Screen Web Apps no iOS/iPadOS 18.4 ou posterior. Em versões anteriores do iOS, o sistema pode continuar a aplicar o bloqueio automático.
