var e=`print`,t=`en-US`,n={title:`Print Parameters`,order:13,group:`calculator`},r=[{depth:1,text:`Print Parameters`,slug:`user-content-print-parameters`},{depth:2,text:`How to fill in the parameters`,slug:`user-content-how-to-fill-in-the-parameters`},{depth:2,text:`Energy example: three prints`,slug:`user-content-energy-example-three-prints`},{depth:2,text:`Energy is not the machine`,slug:`user-content-energy-is-not-the-machine`},{depth:2,text:`Common time and energy mistakes`,slug:`user-content-common-time-and-energy-mistakes`}],i=`<h1 id="user-content-print-parameters">Print Parameters</h1>
<p>Here you enter the print time and the energy used. The time also sets how much of the machine goes into the cost.</p>
<h2 id="user-content-how-to-fill-in-the-parameters">How to fill in the parameters</h2>
<ol>
<li>In <strong>Print Time</strong>, enter hours and minutes as your slicer shows them.</li>
<li>In <strong>Printer Power</strong>, enter the average consumption in watts.</li>
<li>In <strong>Energy Cost</strong>, enter the price per kWh from your electricity bill.</li>
<li>At the <strong>Detailed</strong> or <strong>Complete</strong> level, in FDM, choose the <strong>Printer</strong>. The power is filled in from its data.</li>
</ol>
<p>The energy values include a small extra amount for heating.</p>
<h2 id="user-content-energy-example-three-prints">Energy example: three prints</h2>
<table>
<thead>
<tr>
<th>Print</th>
<th>Power</th>
<th>Price per kWh</th>
<th>Energy</th>
</tr>
</thead>
<tbody>
<tr>
<td>5 hours</td>
<td>250 W</td>
<td>R$ 0.80</td>
<td>R$ 1.01</td>
</tr>
<tr>
<td>7 hours</td>
<td>120 W</td>
<td>R$ 0.95</td>
<td>R$ 0.80</td>
</tr>
<tr>
<td>6 hours</td>
<td>150 W</td>
<td>R$ 0.95</td>
<td>R$ 0.86</td>
</tr>
</tbody>
</table>
<p>Energy is usually small per part, but it adds up on large batches.</p>
<h2 id="user-content-energy-is-not-the-machine">Energy is not the machine</h2>
<p>Energy is the electricity bill. Equipment wear is in <a href="#user-content-machine-costs">Machine Costs</a>, and your own working time is in <a href="#user-content-labor">Labor</a>.</p>
<p>If you do not know your printer's consumption, a plug-in power meter shows the average power during a print.</p>
<p>When you change printers, check the power again before reusing an old price.</p>
<h2 id="user-content-common-time-and-energy-mistakes">Common time and energy mistakes</h2>
<ul>
<li>Using the maximum power on the label instead of average consumption.</li>
<li>Not reviewing the slicer time after changing the infill.</li>
<li>Using a kWh price without the taxes on your bill.</li>
</ul>`;export{n as frontmatter,i as html,t as locale,e as slug,r as toc};