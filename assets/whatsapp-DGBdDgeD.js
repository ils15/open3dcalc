var e=`whatsapp`,t=`en-US`,n={title:`WhatsApp Proposals`,order:32,group:`sales`},r=[{depth:1,text:`WhatsApp Proposals`,slug:`user-content-whatsapp-proposals`},{depth:2,text:`How to send a message`,slug:`user-content-how-to-send-a-message`},{depth:2,text:`The templates`,slug:`user-content-the-templates`},{depth:2,text:`Automatic fill-in example`,slug:`user-content-automatic-fill-in-example`},{depth:2,text:`Common message mistakes`,slug:`user-content-common-message-mistakes`}],i=`<h1 id="user-content-whatsapp-proposals">WhatsApp Proposals</h1>
<p>The app builds the message from the order details and opens WhatsApp with the text ready. You are the one who sends it. The built-in templates are written in Portuguese; you can edit them or create your own.</p>
<p><img src="wiki/en-US/whatsapp.webp" alt="WhatsApp message window with template and preview"></p>
<h2 id="user-content-how-to-send-a-message">How to send a message</h2>
<ol>
<li>Fill in your details in <strong>My Workshop</strong>, on the <strong>Business &#x26; WhatsApp</strong> tab: workshop name, <strong>Official workshop WhatsApp</strong>, <strong>PIX key for payments</strong>, <strong>Default payment terms</strong> and <strong>Default lead time</strong>.</li>
<li>Open <strong>Messages &#x26; proposals for WhatsApp</strong>, through search (Ctrl+K) or the WhatsApp buttons.</li>
<li>Choose one of the five templates.</li>
<li>Fill in <strong>Customer name</strong>, <strong>Customer WhatsApp</strong>, <strong>Project name</strong>, <strong>Total amount (R$)</strong> and <strong>Estimated lead time</strong>. For a saved customer, use <strong>Link registered customer</strong>.</li>
<li>Check the preview. To change the text, select <strong>Edit text freely</strong>.</li>
<li>Select <strong>Send on WhatsApp</strong> or <strong>Copy message</strong>.</li>
</ol>
<p>The app adds the Brazil country code (55) to the number. With no phone number, WhatsApp lets you choose the contact.</p>
<h2 id="user-content-the-templates">The templates</h2>
<table>
<thead>
<tr>
<th>Template</th>
<th>When to use it</th>
</tr>
</thead>
<tbody>
<tr>
<td><strong>Quick proposal</strong></td>
<td>First price for the customer</td>
</tr>
<tr>
<td><strong>Full commercial quote</strong></td>
<td>Formal proposal, with items, validity and PIX</td>
</tr>
<tr>
<td><strong>Start of production</strong></td>
<td>Say the job is in the queue</td>
</tr>
<tr>
<td><strong>Part ready for pickup / shipping</strong></td>
<td>Arrange delivery</td>
</tr>
<tr>
<td><strong>Acompanhamento &#x26; Follow-up</strong></td>
<td>Politely ask for an answer</td>
</tr>
</tbody>
</table>
<h2 id="user-content-automatic-fill-in-example">Automatic fill-in example</h2>
<table>
<thead>
<tr>
<th>Field</th>
<th>Becomes</th>
</tr>
</thead>
<tbody>
<tr>
<td><code>{cliente}</code></td>
<td>Ana</td>
</tr>
<tr>
<td><code>{projeto}</code></td>
<td>Decorative vase</td>
</tr>
<tr>
<td><code>{valor_total}</code></td>
<td>61,05 (the app writes it with a comma)</td>
</tr>
<tr>
<td><code>{prazo}</code></td>
<td>3 to 5 business days</td>
</tr>
<tr>
<td><code>{condicoes_pagamento}</code></td>
<td>50% up front</td>
</tr>
<tr>
<td><code>{chave_pix}</code></td>
<td>your key</td>
</tr>
<tr>
<td><code>{nome_oficina}</code></td>
<td>your workshop name</td>
</tr>
</tbody>
</table>
<p>To write your own texts, use <strong>Manage templates</strong> and <strong>Create new template</strong>. <strong>Restore defaults</strong> brings back the original templates.</p>
<h2 id="user-content-common-message-mistakes">Common message mistakes</h2>
<ul>
<li>Leaving the PIX key empty in the workshop profile.</li>
<li>Not reviewing the value and the deadline before sending.</li>
<li>Thinking the app sends the message on its own.</li>
</ul>`;export{n as frontmatter,i as html,t as locale,e as slug,r as toc};