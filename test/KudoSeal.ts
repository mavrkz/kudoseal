import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { network } from 'hardhat';

void describe('KudoSeal', async function () {
  const connection = await network.create();
  const { fhevm, viem } = connection;
  const [admin, karyawanA, karyawanB, auditor, orangLuar, karyawanC] =
    await viem.getWalletClients();

  async function setupBatch() {
    const kudoseal = await viem.deployContract('KudoSeal');
    await kudoseal.write.setAuditor([auditor.account.address]);
    await kudoseal.write.createBatch();
    const batchId = 1n;

    for (const [recipient, amount] of [
      [karyawanA, 45_000n],
      [karyawanB, 32_500n],
    ] as const) {
      const enc = await fhevm.helpers.encryptUint64({
        value: amount,
        contractAddress: kudoseal.address,
        userAddress: admin.account.address,
      });
      await kudoseal.write.addRecipient([
        batchId,
        recipient.account.address,
        enc.externalEuint64,
        enc.inputProof,
      ]);
    }
    return { kudoseal, batchId };
  }

  void it('batch dibuat dan penerima terdaftar', async function () {
    const { kudoseal, batchId } = await setupBatch();
    const [count, finalized] = await kudoseal.read.batchInfo([batchId]);
    assert.equal(count, 2n);
    assert.equal(finalized, false);
    assert.equal(await kudoseal.read.isRecipient([batchId, karyawanA.account.address]), true);
    assert.equal(await kudoseal.read.isRecipient([batchId, orangLuar.account.address]), false);
  });

  void it('penerima bisa dekripsi nominalnya sendiri', async function () {
    const { kudoseal, batchId } = await setupBatch();
    const handleA = await kudoseal.read.myAmount([batchId], { account: karyawanA.account });
    const clearA = await fhevm.helpers.decryptUint64({
      euint64: handleA,
      contractAddress: kudoseal.address,
      userAddress: karyawanA.account.address,
    });
    assert.equal(clearA, 45_000n);
  });

  void it('penerima A TIDAK bisa dekripsi nominal B', async function () {
    const { kudoseal, batchId } = await setupBatch();
    const handleB = await kudoseal.read.myAmount([batchId], { account: karyawanB.account });
    await assert.rejects(
      fhevm.helpers.decryptUint64({
        euint64: handleB,
        contractAddress: kudoseal.address,
        userAddress: karyawanA.account.address,
      }),
    );
  });

  void it('orang luar tidak bisa ambil handle dan tidak bisa dekripsi total', async function () {
    const { kudoseal, batchId } = await setupBatch();
    await kudoseal.write.finalizeBatch([batchId]);
    await assert.rejects(kudoseal.read.myAmount([batchId], { account: orangLuar.account }));
    const total = await kudoseal.read.batchTotal([batchId]);
    await assert.rejects(
      fhevm.helpers.decryptUint64({
        euint64: total,
        contractAddress: kudoseal.address,
        userAddress: orangLuar.account.address,
      }),
    );
  });

  void it('auditor bisa dekripsi total batch yang benar setelah finalize', async function () {
    const { kudoseal, batchId } = await setupBatch();
    await kudoseal.write.finalizeBatch([batchId]);
    const total = await kudoseal.read.batchTotal([batchId]);
    const clearTotal = await fhevm.helpers.decryptUint64({
      euint64: total,
      contractAddress: kudoseal.address,
      userAddress: auditor.account.address,
    });
    assert.equal(clearTotal, 77_500n);
  });

  void it('bukan admin tidak bisa tambah penerima / finalize', async function () {
    const { kudoseal, batchId } = await setupBatch();
    const enc = await fhevm.helpers.encryptUint64({
      value: 1n,
      contractAddress: kudoseal.address,
      userAddress: orangLuar.account.address,
    });
    await assert.rejects(
      kudoseal.write.addRecipient(
        [batchId, orangLuar.account.address, enc.externalEuint64, enc.inputProof],
        { account: orangLuar.account },
      ),
    );
    await assert.rejects(kudoseal.write.finalizeBatch([batchId], { account: orangLuar.account }));
  });

  void it('mass send: 3 karyawan satu tx, nominal USD beda-beda', async function () {
    const kudoseal = await viem.deployContract('KudoSeal');
    await kudoseal.write.setAuditor([auditor.account.address]);
    await kudoseal.write.createBatch();
    const batchId = 1n;
    // USD cents: $450.00, $325.00, $200.00 — different per employee.
    const rows = [
      [karyawanA, 45_000n],
      [karyawanB, 32_500n],
      [karyawanC, 20_000n],
    ] as const;
    const encs = [];
    for (const [, amount] of rows) {
      encs.push(
        await fhevm.helpers.encryptUint64({
          value: amount,
          contractAddress: kudoseal.address,
          userAddress: admin.account.address,
        }),
      );
    }
    // One transaction for the whole mass send.
    await kudoseal.write.addRecipients([
      batchId,
      rows.map(([r]) => r.account.address),
      encs.map((e) => e.externalEuint64),
      encs.map((e) => e.inputProof),
    ]);
    const [count, finalized] = await kudoseal.read.batchInfo([batchId]);
    assert.equal(count, 3n);
    assert.equal(finalized, false);

    // Each employee decrypts only their own amount.
    for (const [recipient, amount] of rows) {
      const handle = await kudoseal.read.myAmount([batchId], { account: recipient.account });
      const clear = await fhevm.helpers.decryptUint64({
        euint64: handle,
        contractAddress: kudoseal.address,
        userAddress: recipient.account.address,
      });
      assert.equal(clear, amount);
    }
    // A cannot decrypt B's amount.
    const handleB = await kudoseal.read.myAmount([batchId], { account: karyawanB.account });
    await assert.rejects(
      fhevm.helpers.decryptUint64({
        euint64: handleB,
        contractAddress: kudoseal.address,
        userAddress: karyawanA.account.address,
      }),
    );

    // Auditor decrypts the batch total: $450 + $325 + $200 = $975.00.
    await kudoseal.write.finalizeBatch([batchId]);
    const total = await kudoseal.read.batchTotal([batchId]);
    const clearTotal = await fhevm.helpers.decryptUint64({
      euint64: total,
      contractAddress: kudoseal.address,
      userAddress: auditor.account.address,
    });
    assert.equal(clearTotal, 97_500n);
  });

  void it('mass send: panjang array beda / duplikat ditolak', async function () {
    const kudoseal = await viem.deployContract('KudoSeal');
    await kudoseal.write.createBatch();
    const enc = await fhevm.helpers.encryptUint64({
      value: 100n,
      contractAddress: kudoseal.address,
      userAddress: admin.account.address,
    });
    await assert.rejects(
      kudoseal.write.addRecipients([
        1n,
        [karyawanA.account.address, karyawanB.account.address],
        [enc.externalEuint64],
        [enc.inputProof, enc.inputProof],
      ]),
    );
    await assert.rejects(
      kudoseal.write.addRecipients([
        1n,
        [karyawanA.account.address, karyawanA.account.address],
        [enc.externalEuint64, enc.externalEuint64],
        [enc.inputProof, enc.inputProof],
      ]),
    );
  });
});
