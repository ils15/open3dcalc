var e=`bancada-maker`,t=`pt-BR`,n={title:`Bancada Maker`,order:44,group:`workshop`},r=[{depth:1,text:`Bancada Maker`,slug:`user-content-bancada-maker`},{depth:2,text:`Como calcular folga de furo`,slug:`user-content-como-calcular-folga-de-furo`},{depth:2,text:`Como pesar um carretel`,slug:`user-content-como-pesar-um-carretel`},{depth:2,text:`Como conferir a vazão`,slug:`user-content-como-conferir-a-vazão`},{depth:2,text:`Exemplo de medidas na bancada`,slug:`user-content-exemplo-de-medidas-na-bancada`},{depth:2,text:`Insertos térmicos`,slug:`user-content-insertos-térmicos`},{depth:2,text:`Erros comuns na bancada`,slug:`user-content-erros-comuns-na-bancada`}],i=`<h1 id="user-content-bancada-maker">Bancada Maker</h1>
<p>Três ferramentas para o dia a dia: folga de furos e insertos, balança de carretel e vazão do bico.</p>
<p><img src="wiki/pt-BR/bancada.webp" alt="bancada com folga de furos, balança e vazão"></p>
<p>Abra em <strong>Minha Oficina</strong>, na aba <strong>Bancada Maker</strong>.</p>
<h2 id="user-content-como-calcular-folga-de-furo">Como calcular folga de furo</h2>
<ol>
<li>Escolha o material.</li>
<li>Informe o <strong>Diâmetro Nominal (mm)</strong>.</li>
<li>Em <strong>Tipo de Encaixe</strong>, escolha <strong>Folga Deslizante</strong>, <strong>Encaixe Firme</strong> ou <strong>Press-Fit (Interferência)</strong>.</li>
<li>Use o diâmetro mostrado em <strong>Modelar no CAD</strong>.</li>
</ol>
<h2 id="user-content-como-pesar-um-carretel">Como pesar um carretel</h2>
<ol>
<li>Se quiser, escolha o carretel em <strong>Carretel do Meu Estoque (Opcional)</strong>.</li>
<li>Informe <strong>Peso Bruto na Balança (g)</strong>.</li>
<li>Escolha <strong>Marca / Tara do Carretel Vazio</strong> ou use <strong>Tara Manual</strong>.</li>
<li>Toque em <strong>Atualizar Peso no Estoque</strong>.</li>
</ol>
<h2 id="user-content-como-conferir-a-vazão">Como conferir a vazão</h2>
<p>Informe <strong>Camada (mm)</strong>, <strong>Linha (mm)</strong> e <strong>Veloc. (mm/s)</strong> e compare a <strong>Vazão Exigida do Hotend</strong> com o limite do seu bico.</p>
<h2 id="user-content-exemplo-de-medidas-na-bancada">Exemplo de medidas na bancada</h2>
<table>
<thead>
<tr>
<th>Caso</th>
<th>Resultado</th>
</tr>
</thead>
<tbody>
<tr>
<td>Furo de 4 mm em PLA, encaixe firme</td>
<td>modelar com 4,20 mm</td>
</tr>
<tr>
<td>Balança 680 g, tara Bambu 210 g</td>
<td>470 g, cerca de 157,6 m de PLA</td>
</tr>
<tr>
<td>0,2 × 0,42 × 180 mm/s</td>
<td>15,12 mm³/s (faixa de hotend todo metal, 12 a 18)</td>
</tr>
<tr>
<td>0,28 × 0,45 × 200 mm/s</td>
<td>25,2 mm³/s (faixa de alta vazão, 18 a 28)</td>
</tr>
</tbody>
</table>
<p>Taras de referência: Bambu 210 g, Prusament 194 g, Polymaker 140 g e Anycubic 127 g.</p>
<h2 id="user-content-insertos-térmicos">Insertos térmicos</h2>
<table>
<thead>
<tr>
<th>Rosca</th>
<th>Furo no CAD</th>
</tr>
</thead>
<tbody>
<tr>
<td>M2</td>
<td>3,2 mm</td>
</tr>
<tr>
<td>M2.5</td>
<td>3,6 mm</td>
</tr>
<tr>
<td>M3</td>
<td>4,0 mm (6,5 de profundidade e parede de 2,0)</td>
</tr>
<tr>
<td>M4</td>
<td>5,6 mm</td>
</tr>
<tr>
<td>M5</td>
<td>6,4 mm</td>
</tr>
<tr>
<td>M6</td>
<td>8,0 mm</td>
</tr>
</tbody>
</table>
<h2 id="user-content-erros-comuns-na-bancada">Erros comuns na bancada</h2>
<ul>
<li>Usar a folga de um material em outro.</li>
<li>Pesar o carretel com a marca errada na tara.</li>
<li>Passar da vazão que o bico aguenta.</li>
</ul>
<p>Faça sempre um teste, porque cada impressora tem seu ajuste.</p>`;export{n as frontmatter,i as html,t as locale,e as slug,r as toc};