# Tutorial completo — instalar o MeuLeitor Scholar 6.3 — Leitura Pro no iPhone

Este método é gratuito e elimina a expiração de 7 dias da instalação com Xcode/Personal Team.

---

## PARTE A — Preparar no computador

### 1. Descompactar o MeuLeitor

Descompacta `MeuLeitor_PWA_v6.3_LEITURA_PRO.zip`.

Deves ver, entre outros:

- `index.html`
- `manifest.webmanifest`
- `sw.js`
- pasta `css`
- pasta `js`
- pasta `icons`

**Importante:** quando fores carregar o projeto para o GitHub, o `index.html` tem de ficar na raiz do repositório e não dentro de outra pasta adicional.

### 2. Criar uma conta GitHub

Se ainda não tiveres uma conta, cria uma conta gratuita em GitHub.

Não é necessário instalar Git, GitHub Desktop ou qualquer programa no computador. Todo o processo pode ser feito no navegador.

---

## PARTE B — Publicar gratuitamente no GitHub Pages

### 3. Criar o repositório

No GitHub:

1. inicia sessão;
2. escolhe **New repository**;
3. em **Repository name**, escreve, por exemplo, `meuleitor`;
4. escolhe **Public**;
5. cria o repositório.

O repositório contém apenas o programa. **Não coloques os teus livros no GitHub.**

### 4. Carregar os ficheiros

No repositório:

1. escolhe **Add file → Upload files**;
2. abre no computador a pasta `MeuLeitor_PWA_v6_FINAL`;
3. seleciona o conteúdo da pasta: `index.html`, `manifest.webmanifest`, `sw.js`, `css`, `js`, `icons` e os ficheiros de documentação;
4. carrega os ficheiros;
5. confirma com **Commit changes**.

Confirma depois que o GitHub mostra `index.html` diretamente na página principal do repositório.

### 5. Ativar GitHub Pages

1. no repositório, abre **Settings**;
2. no menu lateral, escolhe **Pages**;
3. em **Build and deployment**, na opção **Source**, escolhe **Deploy from a branch**;
4. em **Branch**, escolhe `main`;
5. escolhe a pasta `/(root)`;
6. carrega em **Save**.

O GitHub Pages passa a publicar a aplicação num endereço HTTPS semelhante a:

`https://TEU_UTILIZADOR.github.io/meuleitor/`

Guarda esse endereço.

Se ainda não aparecer imediatamente na página **Settings → Pages**, atualiza essa página mais tarde e usa o endereço que o GitHub apresentar como site publicado.

---

## PARTE C — Instalar no iPhone

### 6. Primeira abertura

No iPhone:

1. liga-te à Internet;
2. abre **Safari**;
3. escreve ou cola o endereço HTTPS do MeuLeitor publicado no GitHub Pages;
4. abre o site e confirma que aparece a biblioteca do MeuLeitor.

Faz esta primeira abertura com Internet. O MeuLeitor instala o seu Service Worker e tenta guardar os componentes necessários à utilização offline.

### 7. Adicionar ao ecrã principal

Ainda no Safari:

1. toca no botão **Partilhar**;
2. escolhe **Adicionar ao ecrã principal**;
3. se aparecer **Abrir como aplicação Web**, mantém essa opção ativada;
4. confirma o nome `MeuLeitor`;
5. toca em **Adicionar**.

O ícone do MeuLeitor passa a aparecer no ecrã principal do iPhone.

A partir daqui, abre-o pelo ícone, e não por uma aba normal do Safari, para teres a experiência de aplicação.

---

## PARTE D — Primeira configuração

### 8. Abrir o MeuLeitor pelo ícone

Abre o novo ícone **MeuLeitor**.

Na primeira utilização recomenda-se manter a Internet ativa até teres aberto a aplicação normalmente e os módulos principais terem sido carregados.

### 9. Pedir armazenamento persistente

No MeuLeitor:

1. abre **Definições**;
2. toca em **Pedir armazenamento persistente**.

O iOS/Safari decide se concede explicitamente esta preferência. Mesmo quando não a concede, a biblioteca pode continuar a funcionar; por segurança, usa backups regulares.

### 10. Definir objetivo diário

Em **Estatísticas**, ajusta o objetivo diário de leitura, por exemplo 30 minutos.

### 11. PIN opcional

Em **Definições → Bloqueio por PIN**, podes definir um PIN local.

Esta PWA não utiliza a API nativa de Face ID da app Swift. O PIN é a alternativa disponível nesta versão Web.

---

## PARTE E — Colocar livros

### 12. Importar PDF, DOCX e EPUB

1. na Biblioteca, toca em **＋**;
2. abre-se o seletor da app **Ficheiros**;
3. seleciona um ou vários ficheiros `.pdf`, `.docx` ou `.epub`;
4. confirma a importação.

Os livros são guardados localmente na aplicação através de IndexedDB.

Podes importar ficheiros a partir de:

- No meu iPhone;
- iCloud Drive;
- pastas de outros serviços que estejam integrados na app Ficheiros.

### 13. O que não deves fazer

Não carregues os teus PDF/DOCX/EPUB para o repositório GitHub. O repositório serve apenas para alojar o programa.

---

## PARTE F — Ler

### 14. PDF

Ao abrir um PDF, o MeuLeitor:

- mostra a página;
- guarda a posição;
- calcula o progresso;
- permite notas e destaques;
- permite OCR da página quando necessário;
- pode ler o texto em voz alta.

### 15. Word/DOCX

O DOCX é convertido no dispositivo para um modo de leitura refluível. O texto adapta-se à largura do iPhone.

Documentos Word com estruturas muito complexas, caixas de texto ou paginação sofisticada podem não ficar visualmente idênticos ao Microsoft Word, porque o objetivo é a leitura e não a reprodução editorial perfeita.

### 16. EPUB

O EPUB abre num leitor paginado e memoriza a posição. A experiência dependerá também da estrutura interna do EPUB original.

---

## PARTE G — Leitura em voz alta

### 17. Iniciar a voz

Dentro de um livro:

1. toca em **•••**;
2. escolhe **▶ Ler em voz alta**.

O MeuLeitor dá prioridade a uma voz `pt-PT` disponibilizada pelo iPhone. Se não existir, tenta outra voz portuguesa.

### 18. Escolher voz natural, estilo, velocidade e temporizador

No menu **•••**, escolhe **🎧 Voz natural**.

Podes configurar:

- perfil de narração: **Natural**, **Audiobook**, **Calmo** ou **Muito claro**;
- idioma da voz;
- seleção automática da voz recomendada ★ ou escolha manual;
- velocidade entre `0,65×` e `1,30×`;
- tom entre `0,85` e `1,15`;
- pausas naturais entre frases;
- sem temporizador;
- 15 minutos;
- 30 minutos;
- 45 minutos;
- 60 minutos.

Durante a leitura aparece uma barra com:

- **⏸ / ▶** — pausa ou retoma;
- indicação do excerto atual;
- **■** — termina a leitura.

Nos PDF, ao terminar o texto da página, o MeuLeitor tenta avançar automaticamente para a página seguinte. Nos EPUB, tenta avançar para a secção/página seguinte. Em DOCX, lê sequencialmente o texto carregado no modo refluível.

### 19. PDF digitalizado sem texto

Se a voz não encontrar texto num PDF digitalizado:

1. abre a página;
2. escolhe **••• → OCR da página**;
3. depois inicia novamente a leitura em voz alta.

Na primeira utilização do OCR pode ser necessária Internet para obter componentes/modelos do Tesseract.

---

## PARTE H — Notas, destaques e Scholar

### 20. Nota

No menu do leitor, escolhe **✎ Nota** e escreve a anotação.

### 21. Guardar seleção

Seleciona texto quando o formato o permitir e escolhe **Guardar seleção**.

### 22. Pesquisa global

Abre **Pesquisa**, escreve o conceito e escolhe entre pesquisa literal ou inteligente.

Na primeira pesquisa de uma obra, a aplicação pode ter de criar o índice textual local.

### 23. Scholar

Abre **Scholar** e escreve uma pergunta, por exemplo:

`Como abordam estas obras a motivação dos alunos?`

A versão PWA utiliza recuperação e síntese extrativa local: mostra passagens relevantes por obra, em vez de depender de uma API paga de IA.

---

## PARTE I — Backup e restauro

### 24. Criar backup

Em **Definições → Criar backup completo**.

O MeuLeitor cria um ZIP com:

- livros;
- metadados;
- progresso;
- notas;
- destaques;
- índices de texto;
- estatísticas;
- preferências.

Guarda o ZIP na app **Ficheiros**, idealmente no iCloud Drive ou noutra localização segura.

### 25. Restaurar

Em **Definições → Restaurar backup**, escolhe o ZIP anteriormente criado.

O restauro adiciona/atualiza os livros incluídos nesse backup.

---

## PARTE J — Usar offline

Depois da primeira abertura completa online:

1. fecha o MeuLeitor;
2. abre-o novamente pelo ícone;
3. podes testar o funcionamento sem rede.

As bibliotecas Web essenciais são guardadas pelo Service Worker quando possível. O OCR pode continuar a necessitar de Internet na primeira utilização de determinados componentes/modelos.

---

## PARTE K — Atualizar o MeuLeitor no futuro

Se existir uma atualização:

1. no GitHub, substitui os ficheiros do programa pelos novos;
2. mantém o mesmo repositório e o mesmo endereço GitHub Pages;
3. volta a abrir o MeuLeitor online.

O Service Worker da nova versão utiliza um identificador de cache diferente e atualiza os ficheiros da aplicação. Antes de qualquer atualização importante, cria um backup da biblioteca.

---

## PARTE L — Resolver problemas

### A opção “Adicionar ao ecrã principal” não aparece

- confirma que estás no **Safari**;
- abre o menu **Partilhar** e percorre as ações disponíveis;
- confirma que abriste o endereço HTTPS publicado, e não um ficheiro local do computador.

### O site do GitHub Pages mostra 404

Confirma:

- `index.html` na raiz do repositório;
- **Settings → Pages → Deploy from a branch**;
- branch `main`;
- pasta `/(root)`.

### PDF não abre

Confirma que o ficheiro é um PDF válido e tenta reimportá-lo. PDFs protegidos/encriptados ou extremamente complexos podem ter limitações no PDF.js.

### Word não mantém a paginação original

É esperado no modo refluível. A aplicação converte o DOCX para leitura adaptada ao iPhone.

### A voz não aparece em PT-PT

O MeuLeitor utiliza as vozes que o Safari disponibiliza no iPhone. Abre **Voz natural**: escolhe o perfil **Natural** ou **Audiobook**, toca em **✨ Selecionar voz recomendada** e depois em **🔊 Ouvir amostra**. A estrela ★ identifica a voz que a aplicação considera mais adequada entre as disponíveis. Para começar, usa velocidade **0,90×** e tom **1,00**.

### A voz parou quando o iPhone ficou bloqueado

A execução de áudio/síntese de voz numa PWA depende das políticas do iOS/Safari. Para sessões longas, mantém a aplicação ativa; o sistema pode suspender uma PWA em segundo plano.

### Perdi a biblioteca

Restaura o último backup ZIP. Não uses o armazenamento local como única cópia de uma biblioteca importante.

---

## Checklist final

- [ ] GitHub criado
- [ ] repositório público `meuleitor`
- [ ] `index.html` na raiz
- [ ] GitHub Pages ativado em `main / (root)`
- [ ] endereço HTTPS aberto no Safari
- [ ] MeuLeitor adicionado ao ecrã principal
- [ ] aplicação aberta pelo ícone
- [ ] armazenamento persistente solicitado
- [ ] primeiro livro importado
- [ ] leitura em voz alta testada
- [ ] backup completo criado

Quando todos estes pontos estiverem concluídos, o MeuLeitor está instalado e pronto a usar sem Xcode e sem renovação semanal.


## V6.3 — verificar as novas correções

- Abre um PDF em **Livro** e confirma que palavras que estavam artificialmente separadas aparecem unidas.
- Avança para a página seguinte depois de teres descido no texto: a página nova deve abrir no topo.
- Deixa o leitor aberto sem tocar no ecrã. Em iOS 18.4 ou posterior, instalado no ecrã principal, o Screen Wake Lock deve impedir o bloqueio automático enquanto o livro estiver aberto e a app permanecer visível.
