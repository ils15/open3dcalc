/** Main-process IPC for durable Desktop consent withdrawal and reconsent. */

import type { IpcMain, IpcMainInvokeEvent } from "electron";
import type { MinimalStorageDb } from "./storageRows.js";
import { readStoredRow, writeStoredRow } from "./storageRows.js";
import {
  clearConsentWithdrawalLock,
  consentWithdrawalLocksPii,
  CONSENT_STORAGE_KEY,
  isValidCurrentConsentReceipt,
  loadConsentWithdrawalLock,
  persistConsentWithdrawalLock,
  readValidConsentEnvelope,
  withdrawnReceiptToLock,
  ConsentWithdrawalGateError,
} from "./consentWithdrawalGate.js";
import { isValidConsentRecordValue } from "./consentRecord.js";
import { newPiiErasureLocksPii } from "./newPiiErasure.js";
import {
  betaElectronPiiRefusal,
  isBetaElectronRuntime,
} from "./betaRuntime.js";

export const CONSENT_IPC_CHANNELS = {
  status: "consent:status",
  withdraw: "consent:withdraw",
  reconsent: "consent:reconsent",
} as const;

interface DatabaseHandle {
  $client: MinimalStorageDb;
}

type TrustedSenderAssertion = (event: IpcMainInvokeEvent) => void;

interface ReconsentInput {
  receipt?: unknown;
  digest?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function serializeConsentState(state: Record<string, unknown>): string {
  return JSON.stringify({ state, version: 1 });
}

/** Register the receipt bridge; withdrawal never deletes or rewrites PII rows. */
export function registerConsentHandlers(
  ipcMain: Pick<IpcMain, "handle">,
  database: DatabaseHandle,
  assertTrustedSender: TrustedSenderAssertion,
  profileDir: string,
  profile: string,
): void {
  if (!/^[a-f0-9]{64}$/.test(profile)) {
    throw new ConsentWithdrawalGateError("profile_binding_unavailable");
  }

  ipcMain.handle(CONSENT_IPC_CHANNELS.status, (event) => {
    if (isBetaElectronRuntime()) {
      throw betaElectronPiiRefusal(CONSENT_IPC_CHANNELS.status);
    }
    assertTrustedSender(event);
    return {
      locked:
        consentWithdrawalLocksPii(database.$client, profileDir, profile) ||
        newPiiErasureLocksPii(profileDir, profile),
    };
  });

  ipcMain.handle(CONSENT_IPC_CHANNELS.withdraw, (event, receiptId: unknown) => {
    if (isBetaElectronRuntime()) {
      throw betaElectronPiiRefusal(CONSENT_IPC_CHANNELS.withdraw);
    }
    assertTrustedSender(event);
    if (newPiiErasureLocksPii(profileDir, profile)) {
      throw new ConsentWithdrawalGateError("erasure_pending");
    }
    if (typeof receiptId !== "string" || receiptId.length === 0) {
      throw new ConsentWithdrawalGateError("receipt_binding_mismatch");
    }
    const persisted = readValidConsentEnvelope(database.$client);
    if (!persisted) {
      throw new ConsentWithdrawalGateError("consent_receipt_absent");
    }
    const state = persisted.envelope.state as Record<string, unknown>;
    const activeReceipt = state.receipt;
    const priorWithdrawn = Array.isArray(state.withdrawnReceipts)
      ? state.withdrawnReceipts.filter(isRecord)
      : [];
    const alreadyWithdrawn = priorWithdrawn.find(
      (receipt) =>
        receipt.receipt_id === receiptId &&
        typeof receipt.withdrawn_at === "string" &&
        Number.isFinite(Date.parse(receipt.withdrawn_at)),
    );

    let withdrawnAt: string;
    let withdrawnReceipt: Record<string, unknown>;
    if (
      isRecord(activeReceipt) &&
      activeReceipt.receipt_id === receiptId &&
      activeReceipt.withdrawn_at === null
    ) {
      withdrawnAt = new Date().toISOString();
      withdrawnReceipt = { ...activeReceipt, withdrawn_at: withdrawnAt };
    } else if (alreadyWithdrawn) {
      withdrawnAt = alreadyWithdrawn.withdrawn_at as string;
      withdrawnReceipt = alreadyWithdrawn;
    } else {
      throw new ConsentWithdrawalGateError("receipt_binding_mismatch");
    }

    // Write the independent lock first. A crash at any later point remains
    // locked, and the data stores themselves are never touched here.
    const lock = persistConsentWithdrawalLock(
      profileDir,
      profile,
      receiptId,
      withdrawnAt,
    );
    withdrawnAt = lock.withdrawnAt;
    withdrawnReceipt = { ...withdrawnReceipt, withdrawn_at: withdrawnAt };

    const nextState = {
      ...state,
      consentGiven: false,
      consentDate: null,
      receipt: null,
      receiptDigest: null,
      withdrawnReceipts: alreadyWithdrawn
        ? priorWithdrawn
        : [...priorWithdrawn, withdrawnReceipt],
    };
    const nextValue = serializeConsentState(nextState);
    if (persisted.value !== nextValue) {
      writeStoredRow(database.$client, CONSENT_STORAGE_KEY, nextValue);
    }
    if (readStoredRow(database.$client, CONSENT_STORAGE_KEY) !== nextValue) {
      throw new ConsentWithdrawalGateError("withdrawal_persistence_unverified");
    }
    return {
      state: "withdrawn" as const,
      locked: true as const,
      receiptId,
      withdrawnAt,
    };
  });

  ipcMain.handle(
    CONSENT_IPC_CHANNELS.reconsent,
    (event, input: ReconsentInput) => {
      if (isBetaElectronRuntime()) {
        throw betaElectronPiiRefusal(CONSENT_IPC_CHANNELS.reconsent);
      }
      assertTrustedSender(event);
      if (newPiiErasureLocksPii(profileDir, profile)) {
        throw new ConsentWithdrawalGateError("erasure_pending");
      }
      const request = isRecord(input) ? input : {};
      if (!isValidCurrentConsentReceipt(request.receipt, request.digest)) {
        throw new ConsentWithdrawalGateError("receipt_invalid");
      }
      const persisted = readValidConsentEnvelope(database.$client);
      if (!persisted) {
        throw new ConsentWithdrawalGateError("consent_record_absent");
      }

      const previousState = persisted.envelope.state as Record<string, unknown>;
      const priorWithdrawn = Array.isArray(previousState.withdrawnReceipts)
        ? previousState.withdrawnReceipts.filter(isRecord)
        : [];
      const lock = loadConsentWithdrawalLock(profileDir, profile);
      const legacyWithdrawal =
        !lock &&
        (previousState.receipt === null ||
          previousState.receipt === undefined) &&
        priorWithdrawn.length > 0
          ? withdrawnReceiptToLock(persisted.value)
          : null;
      const pendingWithdrawal = lock ?? legacyWithdrawal;
      if (!pendingWithdrawal) {
        throw new ConsentWithdrawalGateError("withdrawal_not_pending");
      }
      const withdrawnTimestamp = Date.parse(pendingWithdrawal.withdrawnAt);
      if (
        !Number.isFinite(withdrawnTimestamp) ||
        !priorWithdrawn.some(
          (receipt) =>
            receipt.receipt_id === pendingWithdrawal.receiptId &&
            receipt.withdrawn_at === pendingWithdrawal.withdrawnAt,
        ) ||
        request.receipt.receipt_id === pendingWithdrawal.receiptId ||
        Date.parse(request.receipt.granted_at) <= withdrawnTimestamp
      ) {
        throw new ConsentWithdrawalGateError("receipt_binding_mismatch");
      }

      const nextState = {
        ...previousState,
        privacyBannerDismissed: true,
        consentGiven: true,
        consentDate: Date.parse(request.receipt.granted_at),
        receipt: request.receipt,
        receiptDigest: request.digest,
      };
      const nextValue = serializeConsentState(nextState);
      if (!isValidConsentRecordValue(nextValue)) {
        throw new ConsentWithdrawalGateError("receipt_invalid");
      }

      // Persist and read back the validated receipt before removing the lock.
      writeStoredRow(database.$client, CONSENT_STORAGE_KEY, nextValue);
      if (readStoredRow(database.$client, CONSENT_STORAGE_KEY) !== nextValue) {
        throw new ConsentWithdrawalGateError(
          "reconsent_persistence_unverified",
        );
      }
      if (lock) {
        clearConsentWithdrawalLock(profileDir, profile, lock.receiptId);
      }
      if (consentWithdrawalLocksPii(database.$client, profileDir, profile)) {
        throw new ConsentWithdrawalGateError("reconsent_unlock_unverified");
      }
      return {
        state: "reconsented" as const,
        locked: false as const,
        receiptId: request.receipt.receipt_id,
        grantedAt: request.receipt.granted_at,
      };
    },
  );
}
