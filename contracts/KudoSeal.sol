// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title KudoSeal — confidential employee performance incentives (BNB Privacy Hackathon, Zama track)
/// @notice HR (admin) registers incentive/bonus batches with encrypted amounts.
///         Bonus amounts differ per employee based on performance, so each
///         employee can decrypt only their own bonus; an optional auditor can
///         decrypt the batch total without seeing individual bonuses.
///         Plaintext amounts never appear on-chain. Amounts are USD cents
///         (USDC/USDT denomination); this contract records them encrypted —
///         token settlement is separate and not performed here. Employee
///         names are never stored on-chain (dashboard-local labels only).
/// @dev Amounts are euint64 handles. ACL grants: recipient -> own amount,
///      auditor -> batch total (granted at finalize), contract -> everything it
///      needs to keep computing. Admin deliberately gets NO decrypt access to
///      individual amounts after registration.
contract KudoSeal is ZamaBscConfig {
    address public admin; // HR / finance
    address public auditor; // optional: may decrypt batch totals only

    struct Batch {
        uint256 recipientCount;
        bool finalized;
        euint64 totalEncrypted;
    }

    uint256 public batchCount;
    mapping(uint256 => Batch) private _batches;
    mapping(uint256 => mapping(address => euint64)) private _amount;
    mapping(uint256 => mapping(address => bool)) public isRecipient;

    event BatchCreated(uint256 indexed batchId);
    event RecipientAdded(uint256 indexed batchId, address indexed recipient);
    event BatchFinalized(uint256 indexed batchId, uint256 recipientCount);
    event AuditorSet(address indexed auditor);

    modifier onlyAdmin() {
        require(msg.sender == admin, "only admin");
        _;
    }

    constructor() {
        admin = msg.sender;
    }

    function setAuditor(address _auditor) external onlyAdmin {
        auditor = _auditor;
        emit AuditorSet(_auditor);
    }

    function createBatch() external onlyAdmin returns (uint256 batchId) {
        batchId = ++batchCount;
        emit BatchCreated(batchId);
    }

    /// @notice Register a recipient with an encrypted amount.
    /// @param encAmount external euint64 handle produced by the admin client
    /// @param inputProof ZK proof binding the ciphertext to this contract+admin
    function addRecipient(
        uint256 batchId,
        address recipient,
        externalEuint64 encAmount,
        bytes calldata inputProof
    ) external onlyAdmin {
        Batch storage b = _batches[batchId];
        require(batchId != 0 && batchId <= batchCount, "no batch");
        require(!b.finalized, "finalized");
        _addRecipient(b, batchId, recipient, encAmount, inputProof);
    }

    /// @notice Mass send: register many employees in ONE transaction, each
    ///         with their own (different) encrypted USD amount. Employee
    ///         names stay off-chain (dashboard-local); on-chain there is
    ///         only the wallet address + encrypted amount per recipient.
    /// @param recipients employee wallet addresses
    /// @param encAmounts external euint64 handle per recipient (USD cents)
    /// @param inputProofs ZK proof per recipient, same order as recipients
    function addRecipients(
        uint256 batchId,
        address[] calldata recipients,
        externalEuint64[] calldata encAmounts,
        bytes[] calldata inputProofs
    ) external onlyAdmin {
        require(
            recipients.length == encAmounts.length &&
                recipients.length == inputProofs.length,
            "length mismatch"
        );
        require(recipients.length > 0, "empty");
        Batch storage b = _batches[batchId];
        require(batchId != 0 && batchId <= batchCount, "no batch");
        require(!b.finalized, "finalized");
        for (uint256 i = 0; i < recipients.length; i++) {
            _addRecipient(b, batchId, recipients[i], encAmounts[i], inputProofs[i]);
        }
    }

    function _addRecipient(
        Batch storage b,
        uint256 batchId,
        address recipient,
        externalEuint64 encAmount,
        bytes calldata inputProof
    ) internal {
        require(recipient != address(0), "zero recipient");
        require(!isRecipient[batchId][recipient], "duplicate");

        euint64 amount = FHE.fromExternal(encAmount, inputProof);
        FHE.allowThis(amount);
        FHE.allow(amount, recipient); // only the recipient may decrypt it

        _amount[batchId][recipient] = amount;
        isRecipient[batchId][recipient] = true;
        b.recipientCount++;

        euint64 newTotal = FHE.add(b.totalEncrypted, amount);
        FHE.allowThis(newTotal);
        b.totalEncrypted = newTotal;

        emit RecipientAdded(batchId, recipient);
    }

    /// @notice Seal the batch and grant the auditor decrypt access to the total.
    function finalizeBatch(uint256 batchId) external onlyAdmin {
        Batch storage b = _batches[batchId];
        require(batchId != 0 && batchId <= batchCount, "no batch");
        require(!b.finalized, "finalized");
        require(b.recipientCount > 0, "empty");
        b.finalized = true;
        if (auditor != address(0)) {
            FHE.allow(b.totalEncrypted, auditor);
        }
        emit BatchFinalized(batchId, b.recipientCount);
    }

    function batchInfo(uint256 batchId)
        external
        view
        returns (uint256 recipientCount, bool finalized)
    {
        Batch storage b = _batches[batchId];
        return (b.recipientCount, b.finalized);
    }

    /// @notice Recipient reads own encrypted handle; decryption is off-chain via
    ///         Zama user-decrypt, which the ACL permits only for that recipient.
    function myAmount(uint256 batchId) external view returns (euint64) {
        require(isRecipient[batchId][msg.sender], "not recipient");
        return _amount[batchId][msg.sender];
    }

    /// @notice Encrypted batch total handle. Only the auditor holds ACL access
    ///         (granted at finalize); anyone else holding the handle cannot decrypt.
    function batchTotal(uint256 batchId) external view returns (euint64) {
        require(batchId != 0 && batchId <= batchCount, "no batch");
        return _batches[batchId].totalEncrypted;
    }
}
