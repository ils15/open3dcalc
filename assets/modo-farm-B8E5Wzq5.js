var e=`modo-farm`,t=`en-US`,n={title:`Farm Mode`,order:45,group:`workshop`},r=[{depth:1,text:`Farm Mode`,slug:`user-content-farm-mode`},{depth:2,text:`How to simulate a batch`,slug:`user-content-how-to-simulate-a-batch`},{depth:2,text:`Example: 100 parts on two printers`,slug:`user-content-example-100-parts-on-two-printers`},{depth:2,text:`Common Farm Mode mistakes`,slug:`user-content-common-farm-mode-mistakes`}],i=`<h1 id="user-content-farm-mode">Farm Mode</h1>
<p>For large orders, Farm Mode shows how many plates, hours and days the batch will take on your printers.</p>
<p><img src="wiki/en-US/farm.webp" alt="farm mode with printer fleet and batch simulator"></p>
<p>Switch to it in <strong>Settings</strong>, under <strong>Calculator Layout</strong>, or through search with Ctrl+K.</p>
<h2 id="user-content-how-to-simulate-a-batch">How to simulate a batch</h2>
<ol>
<li>Enter the print time for one full plate in the calculator.</li>
<li>In Farm Mode, fill in <strong>Batch Units</strong>, <strong>Parts / Plate</strong> and <strong>Prep / Plate (min)</strong>.</li>
<li>Choose the <strong>Daily Shift</strong>: 8h, 16h or 24h.</li>
<li>In the <strong>Fleet Panel &#x26; Job Assignment</strong>, mark the printers for the job and the status of each one: <strong>Idle</strong>, <strong>Printing</strong> or <strong>Maintenance</strong>.</li>
<li>Read <strong>Plates</strong>, <strong>Demand / Day Cap.</strong>, <strong>Parallel Wall Time</strong> and <strong>Est. Lead Time</strong>.</li>
<li>If you like, select <strong>Apply … units to Calculator</strong>.</li>
</ol>
<p>Printer statuses are not saved when you leave the screen. Use <strong>Manage Fleet</strong> to edit the list.</p>
<h2 id="user-content-example-100-parts-on-two-printers">Example: 100 parts on two printers</h2>
<p>8 parts per plate, 5 hours of printing and 15 minutes of prep per plate, 16-hour shift, 2 idle printers and 1 in maintenance.</p>
<table>
<thead>
<tr>
<th>Result</th>
<th>Value</th>
</tr>
</thead>
<tbody>
<tr>
<td>Plates</td>
<td>13</td>
</tr>
<tr>
<td>Machine hours</td>
<td>68.25 h</td>
</tr>
<tr>
<td>Parallel time</td>
<td>36.75 h</td>
</tr>
<tr>
<td>Lead time</td>
<td>3 business days</td>
</tr>
</tbody>
</table>
<p>Compare the 8, 16 and 24 hour shifts before agreeing on a deadline with the customer. Long shifts only count if someone can swap the plates during that time.</p>
<h2 id="user-content-common-farm-mode-mistakes">Common Farm Mode mistakes</h2>
<ul>
<li>Marking a broken printer as idle.</li>
<li>Entering the time for one part instead of the full plate.</li>
<li>Promising a deadline with no slack for failures. See <a href="#user-content-risk--failures">Risk &#x26; Failures</a>.</li>
</ul>`;export{n as frontmatter,i as html,t as locale,e as slug,r as toc};