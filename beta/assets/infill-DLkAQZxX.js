var e=`infill`,t=`pt-BR`,n={title:`Calculadora de infill`,order:43,group:`workshop`},r=[{depth:1,text:`Calculadora de infill`,slug:`user-content-calculadora-de-infill`},{depth:2,text:`Como comparar preenchimentos`,slug:`user-content-como-comparar-preenchimentos`},{depth:2,text:`Exemplo: bloco de 50 × 50 × 30 mm`,slug:`user-content-exemplo-bloco-de-50--50--30-mm`},{depth:2,text:`Como escolher a porcentagem`,slug:`user-content-como-escolher-a-porcentagem`},{depth:2,text:`Erros comuns no infill`,slug:`user-content-erros-comuns-no-infill`}],i=`<h1 id="user-content-calculadora-de-infill">Calculadora de infill</h1>
<p>O preenchimento muda o peso e o custo da peça. Aqui você compara várias porcentagens antes de fatiar.</p>
<p><img src="wiki/pt-BR/infill.webp" alt="calculadora de infill com medidas e comparação"></p>
<h2 id="user-content-como-comparar-preenchimentos">Como comparar preenchimentos</h2>
<ol>
<li>Abra <strong>Calculadora de Infill</strong>.</li>
<li>Informe <strong>Largura</strong>, <strong>Profundidade</strong> e <strong>Altura</strong> da peça.</li>
<li>Informe <strong>Espessura da Parede</strong>, <strong>Camadas Topo/Base</strong> e <strong>Altura da Camada</strong>.</li>
<li>Escolha o <strong>Material</strong> e o <strong>Infill %</strong>.</li>
<li>Veja <strong>Peso Estimado</strong>, <strong>Custo do Material</strong> e a <strong>Comparação de Infill</strong>.</li>
<li>Toque em <strong>Aplicar … na Calculadora</strong> para levar a porcentagem.</li>
</ol>
<h2 id="user-content-exemplo-bloco-de-50--50--30-mm">Exemplo: bloco de 50 × 50 × 30 mm</h2>
<p>Parede de 1,2 mm, 4 camadas de topo e base, camada de 0,2 mm, PLA a R$ 125 por kg.</p>
<table>
<thead>
<tr>
<th>Infill</th>
<th>Peso</th>
<th>Custo</th>
</tr>
</thead>
<tbody>
<tr>
<td>10%</td>
<td>21,8 g</td>
<td>R$ 2,72</td>
</tr>
<tr>
<td>20%</td>
<td>29,7 g</td>
<td>R$ 3,71</td>
</tr>
<tr>
<td>30%</td>
<td>37,6 g</td>
<td>R$ 4,70</td>
</tr>
<tr>
<td>50%</td>
<td>53,4 g</td>
<td>R$ 6,68</td>
</tr>
<tr>
<td>100%</td>
<td>93,0 g</td>
<td>R$ 11,63</td>
</tr>
</tbody>
</table>
<p>Com 15%, o peso é 25,8 g.</p>
<h2 id="user-content-como-escolher-a-porcentagem">Como escolher a porcentagem</h2>
<p>Peças de enfeite aceitam pouco preenchimento. Peças que levam força pedem mais paredes e preenchimento. Teste uma peça antes de produzir em quantidade.</p>
<p>Para conferir a economia, compare duas linhas da tabela. Passar de 20% para 10% no bloco do exemplo tira 7,9 g e R$ 0,99 do custo de cada peça.</p>
<p>Depois de aplicar a porcentagem, volte à calculadora e confira o peso e o preço.</p>
<h2 id="user-content-erros-comuns-no-infill">Erros comuns no infill</h2>
<ul>
<li>Usar 100% sem necessidade.</li>
<li>Esquecer que paredes e topo também pesam.</li>
<li>Tratar a estimativa como o peso exato do fatiador.</li>
</ul>
<p>Veja também <a href="#user-content-modelo-3d-e-g-code">Modelo 3D e G-code</a>.</p>`;export{n as frontmatter,i as html,t as locale,e as slug,r as toc};