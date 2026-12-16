# Pagamentos

A experiência de pagamento é validada com um provedor **simulado** (`apps/api/src/gateway.ts → mockGateway`). A integração real com o Mercado Pago é uma etapa posterior.

## Estados

| Status      | Significado                                   | Pode ir para                         |
|-------------|-----------------------------------------------|--------------------------------------|
| `pending`   | Cobrança criada, aguardando pagamento/análise | `approved`, `rejected`, `cancelled`  |
| `approved`  | Pago                                          | `refunded`                           |
| `rejected`  | Recusado pelo emissor/provedor (final)        | —                                    |
| `cancelled` | Cancelado antes de pagar (final)              | —                                    |
| `refunded`  | Estornado (final)                             | —                                    |

As transições ficam em `packages/core/src/payments.ts` e valem para a API e para o painel.

Efeitos colaterais:

- `approved` confirma o agendamento (`scheduled → confirmed`).
- Cancelar um agendamento cancela o pagamento pendente ou estorna o aprovado.
- Um pagamento recusado é final: tentar de novo cria uma **nova cobrança** para o mesmo agendamento (`POST /api/public/payments/:id/retry`).

## Regras do estabelecimento

Em `SiteContent.paymentPolicy`, editáveis no painel (Site → Regras de pagamento):

- `allowOnSite`: permite pagar no salão.
- `depositPercent`: percentual cobrado online (100 = integral; 30 = sinal de 30%).
- `cancellationHours`: antecedência mínima para o cliente cancelar pelo site.

## Mock

| Método | Comportamento                                                                 |
|--------|-------------------------------------------------------------------------------|
| Cartão | final `0002` → recusado; final `0003` → fica pendente (análise); outros → aprovado |
| Pix    | gera código copia-e-cola; a confirmação é simulada pelo botão no site (no real, vem por webhook) |

## Integração com o Mercado Pago (próxima etapa)

1. Implementar `PaymentGateway` com o SDK do Mercado Pago (Checkout API / Payments API): `createCharge` → `POST /v1/payments` (Pix devolve `point_of_interaction.transaction_data.qr_code`); `chargeCard` com token gerado no front pelo `MercadoPago.js` (o número do cartão nunca passa pela nossa API); `refund` → `POST /v1/payments/:id/refunds`.
2. Webhook `POST /api/webhooks/mercadopago` validando a assinatura `x-signature`, buscando o pagamento e chamando `setPaymentStatus`.
3. Mapear status: `pending`/`in_process` → `pending`; `approved` → `approved`; `rejected` → `rejected`; `cancelled` → `cancelled`; `refunded`/`charged_back` → `refunded`.
4. Credenciais em variáveis de ambiente (`MP_ACCESS_TOKEN`, `MP_PUBLIC_KEY`, `MP_WEBHOOK_SECRET`).
