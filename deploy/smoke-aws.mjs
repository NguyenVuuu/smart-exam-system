import assert from 'node:assert/strict'

// Test the EC2 role without using workstation credentials from the copied env.
for (const name of ['AWS_PROFILE', 'AWS_DEFAULT_PROFILE', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY',
  'AWS_SESSION_TOKEN', 'AWS_EC2_METADATA_DISABLED', 'AWS_SHARED_CREDENTIALS_FILE', 'AWS_CONFIG_FILE']) {
  delete process.env[name]
}
const tokenResponse = await fetch('http://169.254.169.254/latest/api/token', {
  method: 'PUT', headers: { 'X-aws-ec2-metadata-token-ttl-seconds': '60' }, signal: AbortSignal.timeout(5000),
})
assert(tokenResponse.ok, `EC2 metadata token: HTTP ${tokenResponse.status}`)
const roleResponse = await fetch('http://169.254.169.254/latest/meta-data/iam/security-credentials/', {
  headers: { 'X-aws-ec2-metadata-token': await tokenResponse.text() }, signal: AbortSignal.timeout(5000),
})
assert(roleResponse.ok, `EC2 role metadata: HTTP ${roleResponse.status}`)
assert.equal((await roleResponse.text()).trim(), 'soes-demo-ec2-role', 'Unexpected EC2 role')
console.log('PASS: container can obtain the expected EC2 role through IMDSv2')

const { S3Client, GetBucketLocationCommand, ListObjectVersionsCommand } = await import('@aws-sdk/client-s3')
const { RekognitionClient, DescribeCollectionCommand } = await import('@aws-sdk/client-rekognition')
const s3 = new S3Client({ region: process.env.AWS_S3_REGION, maxAttempts: 1 })
const face = new RekognitionClient({ region: process.env.AWS_FACE_REGION, maxAttempts: 1 })
try {
  for (const Bucket of [process.env.AWS_S3_FILES_BUCKET, process.env.AWS_S3_EVIDENCE_BUCKET]) {
    assert(Bucket, 'S3 bucket configuration is missing')
    await s3.send(new GetBucketLocationCommand({ Bucket }))
    await s3.send(new ListObjectVersionsCommand({ Bucket, MaxKeys: 1 }))
    console.log(`PASS: S3 location and version listing for ${Bucket}`)
  }
  assert(process.env.AWS_FACE_COLLECTION_ID, 'Face collection configuration is missing')
  await face.send(new DescribeCollectionCommand({ CollectionId: process.env.AWS_FACE_COLLECTION_ID }))
  console.log('PASS: Rekognition collection is accessible')
} catch (error) {
  console.error(`AWS check failed: ${error.name}, HTTP ${error.$metadata?.httpStatusCode ?? 'unavailable'}`)
  process.exitCode = 1
} finally {
  s3.destroy()
  face.destroy()
}
