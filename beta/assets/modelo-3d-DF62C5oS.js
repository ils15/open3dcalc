var e=`modelo-3d`,t=`en-US`,n={title:`3D Model and G-code`,order:11,group:`calculator`},r=[{depth:1,text:`3D Model and G-code`,slug:`user-content-3d-model-and-g-code`},{depth:2,text:`How to estimate from a file`,slug:`user-content-how-to-estimate-from-a-file`},{depth:2,text:`How to tune the estimate`,slug:`user-content-how-to-tune-the-estimate`},{depth:2,text:`Calibration example`,slug:`user-content-calibration-example`},{depth:2,text:`See the nozzle path`,slug:`user-content-see-the-nozzle-path`},{depth:2,text:`Compare models`,slug:`user-content-compare-models`},{depth:2,text:`Common 3D file mistakes`,slug:`user-content-common-3d-file-mistakes`}],i=`<h1 id="user-content-3d-model-and-g-code">3D Model and G-code</h1>
<p>Upload the part file and the app estimates weight and time. It is useful for quoting before you slice. If you already have the G-code from your slicer, use it: it is more accurate.</p>
<h2 id="user-content-how-to-estimate-from-a-file">How to estimate from a file</h2>
<ol>
<li>In the <strong>Material</strong> section, drag the file onto <strong>Drag your 3D file here</strong>. On a phone, select <strong>Tap to select a file</strong>.</li>
<li>Upload STL, OBJ, 3MF or G-code (.g or .gcode). The limit is 50 MB.</li>
<li>Check the weight, print time and dimensions.</li>
<li>If you like, turn on <strong>Estimate support</strong>.</li>
<li>If you have the part's G-code, load it under <strong>Use G-code as reference</strong>.</li>
<li>Review the values that went into the calculator before settling on the price.</li>
</ol>
<p>The <strong>Estimated</strong> badge means an approximate calculation. The <strong>Accurate (G-code)</strong> badge means the values came from the slicer. The estimate before slicing can be off by about 30%.</p>
<p>To try it without a file, use <strong>Benchy (STL)</strong> or <strong>Benchy (G-code)</strong>.</p>
<h2 id="user-content-how-to-tune-the-estimate">How to tune the estimate</h2>
<ol>
<li>In <strong>Estimation mode</strong>, choose <strong>Custom</strong>.</li>
<li>Enter the <strong>Calibration (k)</strong>. It multiplies the estimated weight.</li>
<li>Compare with the weight of a part you already printed and adjust the value.</li>
</ol>
<h2 id="user-content-calibration-example">Calibration example</h2>
<table>
<thead>
<tr>
<th>Item</th>
<th>Value</th>
</tr>
</thead>
<tbody>
<tr>
<td>Estimated weight</td>
<td>10 g</td>
</tr>
<tr>
<td>Calibration (k)</td>
<td>1.2</td>
</tr>
<tr>
<td>Adjusted weight</td>
<td>12 g</td>
</tr>
</tbody>
</table>
<p>If your parts always weigh 20% more than the app estimates, use k equal to 1.2.</p>
<h2 id="user-content-see-the-nozzle-path">See the nozzle path</h2>
<p>With a G-code loaded, select <strong>Preview toolpath</strong>. Use the layer control to move up and down the part.</p>
<h2 id="user-content-compare-models">Compare models</h2>
<p>Select <strong>Add to comparison</strong> on each file and then <strong>Compare models</strong>.</p>
<h2 id="user-content-common-3d-file-mistakes">Common 3D file mistakes</h2>
<ul>
<li>Settling the price on an STL estimate alone.</li>
<li>Uploading a file over 50 MB or with a very heavy mesh.</li>
<li>Forgetting support on parts with overhangs.</li>
<li>Leaving the wrong material density, which distorts the weight.</li>
</ul>
<p>The weight fields are under <a href="#user-content-material">Material</a>.</p>`;export{n as frontmatter,i as html,t as locale,e as slug,r as toc};