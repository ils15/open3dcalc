var e=`modelo-3d`,t=`pt-BR`,n={title:`Modelo 3D e G-code`,order:11,group:`calculator`},r=[{depth:1,text:`Modelo 3D e G-code`,slug:`user-content-modelo-3d-e-g-code`},{depth:2,text:`Como estimar a partir de um arquivo`,slug:`user-content-como-estimar-a-partir-de-um-arquivo`},{depth:2,text:`Como ajustar a estimativa`,slug:`user-content-como-ajustar-a-estimativa`},{depth:2,text:`Exemplo de calibração`,slug:`user-content-exemplo-de-calibração`},{depth:2,text:`Ver o caminho do bico`,slug:`user-content-ver-o-caminho-do-bico`},{depth:2,text:`Comparar modelos`,slug:`user-content-comparar-modelos`},{depth:2,text:`Erros comuns com arquivos 3D`,slug:`user-content-erros-comuns-com-arquivos-3d`}],i=`<h1 id="user-content-modelo-3d-e-g-code">Modelo 3D e G-code</h1>
<p>Envie o arquivo da peça e o app estima peso e tempo. Serve para orçar antes de fatiar. Se você já tem o G-code do fatiador, use-o: ele é mais preciso.</p>
<h2 id="user-content-como-estimar-a-partir-de-um-arquivo">Como estimar a partir de um arquivo</h2>
<ol>
<li>Na seção <strong>Material</strong>, arraste o arquivo para <strong>Arraste seu arquivo 3D aqui</strong>. No celular, toque em <strong>Toque para selecionar arquivo</strong>.</li>
<li>Envie STL, OBJ, 3MF ou G-code (.g ou .gcode). O limite é de 50 MB.</li>
<li>Confira peso, tempo de impressão e dimensões.</li>
<li>Se quiser, ligue <strong>Estimar suporte</strong>.</li>
<li>Se houver o G-code da peça, carregue-o em <strong>Usar G-code como referência</strong>.</li>
<li>Revise os valores que entraram na calculadora antes de fechar o preço.</li>
</ol>
<p>O selo <strong>Estimado</strong> indica cálculo aproximado. O selo <strong>Preciso (G-code)</strong> indica valores vindos do fatiador. A estimativa antes do fatiamento pode errar em cerca de 30%.</p>
<p>Para testar sem arquivo, use <strong>Benchy (STL)</strong> ou <strong>Benchy (G-code)</strong>.</p>
<h2 id="user-content-como-ajustar-a-estimativa">Como ajustar a estimativa</h2>
<ol>
<li>Em <strong>Modo de estimativa</strong>, escolha <strong>Personalizada</strong>.</li>
<li>Informe a <strong>Calibração (k)</strong>. Ela multiplica o peso estimado.</li>
<li>Compare com o peso de uma peça já impressa e ajuste o valor.</li>
</ol>
<h2 id="user-content-exemplo-de-calibração">Exemplo de calibração</h2>
<table>
<thead>
<tr>
<th>Item</th>
<th>Valor</th>
</tr>
</thead>
<tbody>
<tr>
<td>Peso estimado</td>
<td>10 g</td>
</tr>
<tr>
<td>Calibração (k)</td>
<td>1,2</td>
</tr>
<tr>
<td>Peso ajustado</td>
<td>12 g</td>
</tr>
</tbody>
</table>
<p>Se a sua peça pesa sempre 20% mais do que o app estima, use k igual a 1,2.</p>
<h2 id="user-content-ver-o-caminho-do-bico">Ver o caminho do bico</h2>
<p>Com um G-code carregado, toque em <strong>Pré-visualizar caminho de ferramenta</strong>. Use o controle de camadas para subir e descer pela peça.</p>
<h2 id="user-content-comparar-modelos">Comparar modelos</h2>
<p>Toque em <strong>Adicionar à comparação</strong> em cada arquivo e depois em <strong>Comparar modelos</strong>.</p>
<h2 id="user-content-erros-comuns-com-arquivos-3d">Erros comuns com arquivos 3D</h2>
<ul>
<li>Fechar o preço só com a estimativa de um STL.</li>
<li>Enviar arquivo maior que 50 MB ou com malha muito pesada.</li>
<li>Esquecer o suporte em peças com balanços.</li>
<li>Deixar a densidade do material errada, o que distorce o peso.</li>
</ul>
<p>Os campos de peso ficam em <a href="#user-content-material">Material</a>.</p>`;export{n as frontmatter,i as html,t as locale,e as slug,r as toc};