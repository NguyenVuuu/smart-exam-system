/**
 * Blockchain Hash Anchoring — Sepolia Testnet
 *
 * Dùng để ghi hash nội dung đề thi lên Ethereum Sepolia testnet,
 * đảm bảo tính toàn vẹn và không thể chỉnh sửa sau khi publish.
 *
 * Luồng: submit đề → hash SHA-256 toàn bộ câu hỏi+đáp án → ghi lên chain → lưu txHash vào DB
 */

import { createHash } from 'crypto'
import { JsonRpcProvider, Wallet, Contract, type ContractTransactionReceipt } from 'ethers'
import { logger } from './logger'

// ABI tối giản — chỉ dùng 2 function: storeHash và getHash
const CONTRACT_ABI = [
  'function storeHash(string examId, string contentHash) external',
  'function getHash(string examId) external view returns (string contentHash, uint256 storedAt)',
  'event HashStored(string indexed examId, string contentHash, uint256 storedAt)',
]
const SEPOLIA_CHAIN_ID = 11155111n

export interface BlockchainAnchorResult {
  txHash: string | null
  blockNumber: number | null
  anchoredAt: Date
  etherscanUrl: string
}

export interface BlockchainVerifyResult {
  isValid: boolean
  onChainHash: string | null
  currentHash: string
  storedAt: Date | null
  txHash: string | null
  etherscanUrl: string | null
}

export function isBlockchainConfigured(): boolean {
  return Boolean(
    process.env.BLOCKCHAIN_RPC_URL
    && process.env.BLOCKCHAIN_PRIVATE_KEY
    && process.env.BLOCKCHAIN_CONTRACT_ADDRESS
  )
}

let cachedProvider: { url: string; provider: JsonRpcProvider } | undefined
const pendingVerifications = new Map<string, Promise<BlockchainVerifyResult>>()

function getProvider() {
  const url = process.env.BLOCKCHAIN_RPC_URL ?? ''
  if (cachedProvider?.url !== url) {
    cachedProvider?.provider.destroy()
    cachedProvider = { url, provider: new JsonRpcProvider(url) }
  }
  return cachedProvider.provider
}

function getSigner() {
  const provider = getProvider()
  return new Wallet(process.env.BLOCKCHAIN_PRIVATE_KEY!, provider)
}

function getContract(withSigner = false) {
  const signerOrProvider = withSigner ? getSigner() : getProvider()
  return new Contract(process.env.BLOCKCHAIN_CONTRACT_ADDRESS!, CONTRACT_ABI, signerOrProvider)
}

/**
 * Serialize object thành JSON canonical — sort keys đệ quy ở mọi level.
 * Đảm bảo cùng dữ liệu luôn cho cùng một chuỗi JSON bất kể thứ tự key.
 */
function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value)
  }
  if (Array.isArray(value)) {
    return '[' + value.map(canonicalJson).join(',') + ']'
  }
  const obj = value as Record<string, unknown>
  const sortedKeys = Object.keys(obj).sort()
  const pairs = sortedKeys.map((key) => JSON.stringify(key) + ':' + canonicalJson(obj[key]))
  return '{' + pairs.join(',') + '}'
}

/**
 * Tính SHA-256 hash của nội dung đề thi.
 * Dùng canonical JSON (sort keys đệ quy) để đảm bảo hash ổn định.
 */
export function computeExamHash(examContent: object): string {
  const canonical = canonicalJson(examContent)
  return createHash('sha256').update(canonical, 'utf8').digest('hex')
}

/**
 * Ghi hash lên blockchain (Sepolia testnet).
 * Trả về txHash và thông tin transaction.
 *
 * Nếu biến môi trường chưa được cấu hình (dev/local), trả về null thay vì throw.
 */
export async function anchorExamHash(
  examId: string,
  contentHash: string,
): Promise<BlockchainAnchorResult | null> {
  if (!isBlockchainConfigured()) {
    logger.warn('Blockchain not configured — skipping anchor', { examId })
    return null
  }

  try {
    if ((await getProvider().getNetwork()).chainId !== SEPOLIA_CHAIN_ID) {
      throw new Error('Blockchain RPC is not connected to Sepolia')
    }
    const existing = getContract(false)
    const [storedHash, storedAtRaw] = await existing.getHash(examId) as [string, bigint]
    if (storedHash) {
      if (storedHash !== contentHash) {
        logger.error('On-chain exam hash conflicts with current content', { examId })
        return null
      }
      return {
        txHash: null,
        blockNumber: null,
        anchoredAt: new Date(Number(storedAtRaw) * 1000),
        etherscanUrl: '',
      }
    }
    const contract = getContract(true)
    const tx = await contract.storeHash(examId, contentHash)
    const receipt: ContractTransactionReceipt = await tx.wait(1) // chờ 1 confirmation

    const txHash = receipt.hash
    const blockNumber = receipt.blockNumber
    const anchoredAt = new Date()
    const etherscanUrl = `https://sepolia.etherscan.io/tx/${txHash}`

    logger.info('Exam hash anchored on blockchain', { examId, txHash, blockNumber })

    return { txHash, blockNumber, anchoredAt, etherscanUrl }
  } catch (error) {
    logger.error('Failed to anchor exam hash on blockchain', { examId, error: String(error) })
    // Không throw — blockchain failure không được block việc publish đề
    return null
  }
}

/**
 * Verify tính toàn vẹn của đề thi bằng cách so sánh hash hiện tại với hash trên chain.
 */
export function verifyExamHash(
  examId: string,
  currentContentHash: string,
  storedTxHash: string,
): Promise<BlockchainVerifyResult> {
  const key = JSON.stringify([
    process.env.BLOCKCHAIN_RPC_URL, process.env.BLOCKCHAIN_CONTRACT_ADDRESS,
    examId, currentContentHash, storedTxHash,
  ])
  const pending = pendingVerifications.get(key)
  if (pending) return pending

  const verification = readExamHash(examId, currentContentHash, storedTxHash)
    .finally(() => { pendingVerifications.delete(key) })
  pendingVerifications.set(key, verification)
  return verification
}

async function readExamHash(
  examId: string,
  currentContentHash: string,
  storedTxHash: string,
): Promise<BlockchainVerifyResult> {
  if (!isBlockchainConfigured()) {
    return {
      isValid: false,
      onChainHash: null,
      currentHash: currentContentHash,
      storedAt: null,
      txHash: storedTxHash,
      etherscanUrl: null,
    }
  }

  try {
    if ((await getProvider().getNetwork()).chainId !== SEPOLIA_CHAIN_ID) {
      throw new Error('Blockchain RPC is not connected to Sepolia')
    }
    const contract = getContract(false)
    const [onChainHash, storedAtRaw] = await contract.getHash(examId) as [string, bigint]

    const isValid = onChainHash === currentContentHash && onChainHash.length > 0
    const storedAt = storedAtRaw > 0n ? new Date(Number(storedAtRaw) * 1000) : null
    const etherscanUrl = storedTxHash ? `https://sepolia.etherscan.io/tx/${storedTxHash}` : null

    return { isValid, onChainHash, currentHash: currentContentHash, storedAt, txHash: storedTxHash, etherscanUrl }
  } catch (error) {
    logger.error('Failed to verify exam hash from blockchain', { examId, error: String(error) })
    return {
      isValid: false,
      onChainHash: null,
      currentHash: currentContentHash,
      storedAt: null,
      txHash: storedTxHash,
      etherscanUrl: storedTxHash ? `https://sepolia.etherscan.io/tx/${storedTxHash}` : null,
    }
  }
}
