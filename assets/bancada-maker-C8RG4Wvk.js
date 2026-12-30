var e=`bancada-maker`,t=`en-US`,n={title:`Maker Toolbox`,order:44,group:`workshop`},r=[{depth:1,text:`Maker Toolbox`,slug:`user-content-maker-toolbox`},{depth:2,text:`How to calculate hole clearance`,slug:`user-content-how-to-calculate-hole-clearance`},{depth:2,text:`How to weigh a spool`,slug:`user-content-how-to-weigh-a-spool`},{depth:2,text:`How to check flow`,slug:`user-content-how-to-check-flow`},{depth:2,text:`Toolbox measurement examples`,slug:`user-content-toolbox-measurement-examples`},{depth:2,text:`Heat-set inserts`,slug:`user-content-heat-set-inserts`},{depth:2,text:`Common toolbox mistakes`,slug:`user-content-common-toolbox-mistakes`}],i=`<h1 id="user-content-maker-toolbox">Maker Toolbox</h1>
<p>Three everyday tools: hole and insert clearance, a spool scale and nozzle flow.</p>
<p><img src="wiki/en-US/bancada.webp" alt="toolbox with hole clearance, scale and flow tools"></p>
<p>Open it in <strong>My Workshop</strong>, on the <strong>Maker Toolbox</strong> tab.</p>
<h2 id="user-content-how-to-calculate-hole-clearance">How to calculate hole clearance</h2>
<ol>
<li>Choose the material.</li>
<li>Enter the <strong>Nominal diameter (mm)</strong>.</li>
<li>Under <strong>Fit type</strong>, choose <strong>Sliding clearance</strong>, <strong>Snug fit</strong> or <strong>Press fit (interference)</strong>.</li>
<li>Use the diameter shown under <strong>Model in CAD</strong>.</li>
</ol>
<h2 id="user-content-how-to-weigh-a-spool">How to weigh a spool</h2>
<ol>
<li>If you like, choose the spool in <strong>Spool from my stock (optional)</strong>.</li>
<li>Enter <strong>Gross weight on scale (g)</strong>.</li>
<li>Choose <strong>Brand / empty spool tare</strong> or use <strong>Tara Manual</strong>.</li>
<li>Select <strong>Update weight in stock</strong>.</li>
</ol>
<h2 id="user-content-how-to-check-flow">How to check flow</h2>
<p>Enter <strong>Layer (mm)</strong>, <strong>Line (mm)</strong> and <strong>Speed (mm/s)</strong>. Then compare <strong>Required hotend flow</strong> with your nozzle's limit.</p>
<h2 id="user-content-toolbox-measurement-examples">Toolbox measurement examples</h2>
<table>
<thead>
<tr>
<th>Case</th>
<th>Result</th>
</tr>
</thead>
<tbody>
<tr>
<td>4 mm hole in PLA, snug fit</td>
<td>model it at 4.20 mm</td>
</tr>
<tr>
<td>Scale at 680 g, Bambu tare 210 g</td>
<td>470 g, about 157.6 m of PLA</td>
</tr>
<tr>
<td>0.2 × 0.42 × 180 mm/s</td>
<td>15.12 mm³/s (all-metal hotend range, 12 to 18)</td>
</tr>
<tr>
<td>0.28 × 0.45 × 200 mm/s</td>
<td>25.2 mm³/s (high-flow range, 18 to 28)</td>
</tr>
</tbody>
</table>
<p>Reference tares: Bambu 210 g, Prusament 194 g, Polymaker 140 g and Anycubic 127 g.</p>
<h2 id="user-content-heat-set-inserts">Heat-set inserts</h2>
<table>
<thead>
<tr>
<th>Thread</th>
<th>Hole in CAD</th>
</tr>
</thead>
<tbody>
<tr>
<td>M2</td>
<td>3.2 mm</td>
</tr>
<tr>
<td>M2.5</td>
<td>3.6 mm</td>
</tr>
<tr>
<td>M3</td>
<td>4.0 mm (6.5 deep, 2.0 wall)</td>
</tr>
<tr>
<td>M4</td>
<td>5.6 mm</td>
</tr>
<tr>
<td>M5</td>
<td>6.4 mm</td>
</tr>
<tr>
<td>M6</td>
<td>8.0 mm</td>
</tr>
</tbody>
</table>
<h2 id="user-content-common-toolbox-mistakes">Common toolbox mistakes</h2>
<ul>
<li>Using one material's clearance for another.</li>
<li>Weighing a spool with the wrong brand for the tare.</li>
<li>Going past the flow your nozzle can handle.</li>
</ul>
<p>Always print a test, because every printer needs its own adjustment.</p>`;export{n as frontmatter,i as html,t as locale,e as slug,r as toc};