---
title: WhatsApp Proposals
order: 32
group: sales
---

# WhatsApp Proposals

The app builds the message from the order details and opens WhatsApp with the text ready. You are the one who sends it. The built-in templates are written in Portuguese; you can edit them or create your own.

![WhatsApp message window with template and preview](wiki/en-US/whatsapp.webp)

## How to send a message

1. Fill in your details in **My Workshop**, on the **Business & WhatsApp** tab: workshop name, **Official workshop WhatsApp**, **PIX key for payments**, **Default payment terms** and **Default lead time**.
2. Open **Messages & proposals for WhatsApp**, through search (Ctrl+K) or the WhatsApp buttons.
3. Choose one of the five templates.
4. Fill in **Customer name**, **Customer WhatsApp**, **Project name**, **Total amount (R$)** and **Estimated lead time**. For a saved customer, use **Link registered customer**.
5. Check the preview. To change the text, select **Edit text freely**.
6. Select **Send on WhatsApp** or **Copy message**.

The app adds the Brazil country code (55) to the number. With no phone number, WhatsApp lets you choose the contact.

## The templates

| Template | When to use it |
| --- | --- |
| **Quick proposal** | First price for the customer |
| **Full commercial quote** | Formal proposal, with items, validity and PIX |
| **Start of production** | Say the job is in the queue |
| **Part ready for pickup / shipping** | Arrange delivery |
| **Acompanhamento & Follow-up** | Politely ask for an answer |

## Automatic fill-in example

| Field | Becomes |
| --- | --- |
| `{cliente}` | Ana |
| `{projeto}` | Decorative vase |
| `{valor_total}` | 61,05 (the app writes it with a comma) |
| `{prazo}` | 3 to 5 business days |
| `{condicoes_pagamento}` | 50% up front |
| `{chave_pix}` | your key |
| `{nome_oficina}` | your workshop name |

To write your own texts, use **Manage templates** and **Create new template**. **Restore defaults** brings back the original templates.

## Common message mistakes

- Leaving the PIX key empty in the workshop profile.
- Not reviewing the value and the deadline before sending.
- Thinking the app sends the message on its own.
