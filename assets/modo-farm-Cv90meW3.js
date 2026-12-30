var e=`modo-farm`,t=`pt-BR`,n={title:`Modo Farm`,order:45,group:`workshop`},r=[{depth:1,text:`Modo Farm`,slug:`user-content-modo-farm`},{depth:2,text:`Como simular um lote`,slug:`user-content-como-simular-um-lote`},{depth:2,text:`Exemplo: 100 peças em duas impressoras`,slug:`user-content-exemplo-100-peças-em-duas-impressoras`},{depth:2,text:`Erros comuns no Modo Farm`,slug:`user-content-erros-comuns-no-modo-farm`}],i=`<h1 id="user-content-modo-farm">Modo Farm</h1>
<p>Para pedidos grandes, o Modo Farm mostra quantas bandejas, horas e dias o lote vai levar com as suas impressoras.</p>
<p><img src="wiki/pt-BR/farm.webp" alt="modo farm com frota e simulador de lote"></p>
<p>Troque em <strong>Configurações</strong>, no <strong>Layout da Calculadora</strong>, ou pela busca com Ctrl+K.</p>
<h2 id="user-content-como-simular-um-lote">Como simular um lote</h2>
<ol>
<li>Informe o tempo de impressão de uma bandeja na calculadora.</li>
<li>No Modo Farm, preencha <strong>Unidades no Lote</strong>, <strong>Peças / Bandeja</strong> e <strong>Preparo / Bandeja (min)</strong>.</li>
<li>Escolha a <strong>Jornada Diária</strong>: 8h, 16h ou 24h.</li>
<li>No <strong>Painel da Frota &#x26; Atribuição de Trabalho</strong>, marque as impressoras do trabalho e o estado de cada uma: <strong>Livre</strong>, <strong>Imprimindo</strong> ou <strong>Manutenção</strong>.</li>
<li>Leia <strong>Bandejas</strong>, <strong>Demanda / Cap. Dia</strong>, <strong>Tempo em Paralelo</strong> e <strong>Prazo Estimado</strong>.</li>
<li>Se quiser, toque em <strong>Aplicar … un. na Calculadora</strong>.</li>
</ol>
<p>Os estados das impressoras não ficam salvos quando você sai da tela. Use <strong>Gerenciar Frota</strong> para editar a lista.</p>
<h2 id="user-content-exemplo-100-peças-em-duas-impressoras">Exemplo: 100 peças em duas impressoras</h2>
<p>8 peças por bandeja, 5 horas de impressão e 15 minutos de preparo por bandeja, jornada de 16 horas, 2 impressoras livres e 1 em manutenção.</p>
<table>
<thead>
<tr>
<th>Resultado</th>
<th>Valor</th>
</tr>
</thead>
<tbody>
<tr>
<td>Bandejas</td>
<td>13</td>
</tr>
<tr>
<td>Horas de máquina</td>
<td>68,25 h</td>
</tr>
<tr>
<td>Tempo em paralelo</td>
<td>36,75 h</td>
</tr>
<tr>
<td>Prazo</td>
<td>3 dias úteis</td>
</tr>
</tbody>
</table>
<p>Compare as jornadas de 8, 16 e 24 horas antes de combinar o prazo com o cliente. Jornadas longas só valem se alguém puder trocar as bandejas nesse período.</p>
<h2 id="user-content-erros-comuns-no-modo-farm">Erros comuns no Modo Farm</h2>
<ul>
<li>Marcar como livre uma impressora que está quebrada.</li>
<li>Informar o tempo de uma peça e não o da bandeja cheia.</li>
<li>Prometer o prazo sem folga para falhas. Veja <a href="#user-content-risco-e-falhas">Risco e Falhas</a>.</li>
</ul>`;export{n as frontmatter,i as html,t as locale,e as slug,r as toc};