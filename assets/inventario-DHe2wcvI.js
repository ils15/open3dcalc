var e=`inventario`,t=`pt-BR`,n={title:`Inventário`,order:41,group:`workshop`,tourId:`inventario-bobinas`},r=[{depth:1,text:`Inventário`,slug:`user-content-inventário`},{depth:2,text:`Como cadastrar um carretel`,slug:`user-content-como-cadastrar-um-carretel`},{depth:2,text:`Baixa de filamento`,slug:`user-content-baixa-de-filamento`},{depth:2,text:`Exemplo de controle de um carretel`,slug:`user-content-exemplo-de-controle-de-um-carretel`},{depth:2,text:`Erros comuns no estoque`,slug:`user-content-erros-comuns-no-estoque`}],i=`<h1 id="user-content-inventário">Inventário</h1>
<p>O estoque mostra quanto filamento resta em cada carretel e avisa quando está acabando. Assim você sabe se dá para aceitar um pedido antes de começar a imprimir.</p>
<p><img src="wiki/pt-BR/estoque.webp" alt="estante de carretéis com peso restante"></p>
<h2 id="user-content-como-cadastrar-um-carretel">Como cadastrar um carretel</h2>
<ol>
<li>Abra <strong>Minha Oficina</strong> e a aba <strong>Estoque</strong>.</li>
<li>Toque em <strong>Cadastrar Carretel</strong>. Na visão <strong>Estante</strong>, o botão é <strong>Novo Carretel</strong>.</li>
<li>Informe cor, acabamento, material e marca.</li>
<li>Em <strong>Quantidade de cores no fio</strong>, escolha <strong>Cor Única</strong>, <strong>Dual Color</strong> ou <strong>Tri Color</strong>.</li>
<li>Informe <strong>Peso atual (g)</strong>, <strong>Peso original (g)</strong>, <strong>Custo por kg</strong> e o <strong>Status do item</strong>: <strong>Em Estoque</strong>, <strong>A Caminho</strong> ou <strong>Vazio</strong>.</li>
</ol>
<p><img src="wiki/pt-BR/carretel-tri.webp" alt="carretel de três cores no cadastro"></p>
<p>Alterne entre <strong>Gestão</strong>, com filtros e totais, e <strong>Estante</strong>, com cartões.</p>
<h2 id="user-content-baixa-de-filamento">Baixa de filamento</h2>
<p>Salvar um cálculo não desconta nada. Depois de imprimir, no resultado da calculadora use <strong>Deduzir … g e reduzir o estoque</strong>. Se o carretel pesar diferente do registrado, atualize pela balança na <a href="#user-content-bancada-maker">Bancada Maker</a>.</p>
<h2 id="user-content-exemplo-de-controle-de-um-carretel">Exemplo de controle de um carretel</h2>
<table>
<thead>
<tr>
<th>Momento</th>
<th>Peso restante</th>
</tr>
</thead>
<tbody>
<tr>
<td>Carretel novo</td>
<td>1.000 g</td>
</tr>
<tr>
<td>Depois de um vaso de 180 g</td>
<td>820 g</td>
</tr>
<tr>
<td>Depois de 10 chaveiros de 8 g</td>
<td>740 g</td>
</tr>
</tbody>
</table>
<p>O aviso <strong>Estoque Baixo (&#x3C; 200g)</strong> destaca os carretéis que precisam de reposição.</p>
<p>Revise a lista antes de comprar filamento, para não repetir uma cor que já está guardada.</p>
<p>Ao receber uma compra, troque o status de <strong>A Caminho</strong> para <strong>Em Estoque</strong>.</p>
<h2 id="user-content-erros-comuns-no-estoque">Erros comuns no estoque</h2>
<ul>
<li>Achar que o cálculo salvo já baixou o filamento.</li>
<li>Informar o peso com o carretel vazio incluído.</li>
<li>Não marcar como <strong>Vazio</strong> o carretel que acabou.</li>
</ul>`;export{n as frontmatter,i as html,t as locale,e as slug,r as toc};