var e=`material`,t=`en-US`,n={title:`Material`,order:12,group:`calculator`},r=[{depth:1,text:`Material`,slug:`user-content-material`},{depth:2,text:`How to fill in FDM material`,slug:`user-content-how-to-fill-in-fdm-material`},{depth:2,text:`How to fill in resin material`,slug:`user-content-how-to-fill-in-resin-material`},{depth:2,text:`Example: PLA parts and a resin miniature`,slug:`user-content-example-pla-parts-and-a-resin-miniature`},{depth:2,text:`Weight estimated from the file`,slug:`user-content-weight-estimated-from-the-file`},{depth:2,text:`Common material mistakes`,slug:`user-content-common-material-mistakes`}],i=`<h1 id="user-content-material">Material</h1>
<p>The <strong>Material</strong> section calculates how much filament or resin the part uses. On many parts it is the biggest cost.</p>
<h2 id="user-content-how-to-fill-in-fdm-material">How to fill in FDM material</h2>
<ol>
<li>Choose the type, such as PLA or PETG.</li>
<li>Enter the cost per kilo that you pay.</li>
<li>Enter the part weight in grams, as your slicer shows it.</li>
<li>At the <strong>Detailed</strong> or <strong>Complete</strong> level, adjust spool usage and purge.</li>
<li>At the <strong>Complete</strong> level, check the density.</li>
<li>If the spool is in your stock, select it in this same section.</li>
</ol>
<p>Spool usage covers what is left over and never becomes a part. At 98%, each gram of part costs a little more than the plain price per kilo.</p>
<h2 id="user-content-how-to-fill-in-resin-material">How to fill in resin material</h2>
<ol>
<li>Enter the price per liter and the volume in ml.</li>
<li>Enter the waste, which covers what stays in the vat and in the supports.</li>
</ol>
<h2 id="user-content-example-pla-parts-and-a-resin-miniature">Example: PLA parts and a resin miniature</h2>
<table>
<thead>
<tr>
<th>Item</th>
<th>Math</th>
<th>Value</th>
</tr>
</thead>
<tbody>
<tr>
<td>50 g of PLA at R$ 125/kg</td>
<td>98% usage</td>
<td>R$ 6.38</td>
</tr>
<tr>
<td>180 g of PLA at R$ 110/kg</td>
<td>98% usage</td>
<td>R$ 20.20</td>
</tr>
<tr>
<td>30 ml at R$ 180/L</td>
<td>10% waste</td>
<td>R$ 5.94</td>
</tr>
</tbody>
</table>
<h2 id="user-content-weight-estimated-from-the-file">Weight estimated from the file</h2>
<p>You can upload an STL, OBJ, 3MF or G-code instead of typing the weight. See <a href="#user-content-3d-model-and-g-code">3D Model and G-code</a>. For several colors, see <a href="#user-content-multicolor-printing">Multicolor Printing</a>.</p>
<h2 id="user-content-common-material-mistakes">Common material mistakes</h2>
<ul>
<li>Using the average market price instead of what you paid.</li>
<li>Forgetting supports and purge in the weight.</li>
<li>Mixing grams (FDM) with milliliters (resin).</li>
<li>Entering the gross weight of the spool.</li>
</ul>`;export{n as frontmatter,i as html,t as locale,e as slug,r as toc};