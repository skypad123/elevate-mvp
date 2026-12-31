# Uploads (audio, images, documents) and generated certificate PDFs. The bucket is private:
# browsers PUT with presigned URLs, private objects are read with presigned GETs, and `public/`
# keys are served by the API's /api/files route.

resource "aws_s3_bucket" "uploads" {
  bucket        = "${local.prefix}-uploads-${local.account_id}"
  force_destroy = !var.protect_data
}

resource "aws_s3_bucket_public_access_block" "uploads" {
  bucket                  = aws_s3_bucket.uploads.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "uploads" {
  bucket = aws_s3_bucket.uploads.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_versioning" "uploads" {
  bucket = aws_s3_bucket.uploads.id

  versioning_configuration {
    status = var.protect_data ? "Enabled" : "Suspended"
  }
}

resource "aws_s3_bucket_cors_configuration" "uploads" {
  bucket = aws_s3_bucket.uploads.id

  cors_rule {
    allowed_methods = ["GET", "HEAD", "PUT"]
    allowed_origins = [local.learner_url, "https://${local.course_sites_domain}", local.teach_url, local.support_url]
    allowed_headers = ["*"]
    expose_headers  = ["ETag"]
    max_age_seconds = 3600
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "uploads" {
  bucket = aws_s3_bucket.uploads.id

  rule {
    id     = "abort-incomplete-multipart-uploads"
    status = "Enabled"

    filter {}

    abort_incomplete_multipart_upload {
      days_after_initiation = 7
    }
  }

  # A deleted hover-preview clip stays as an old version where the bucket is versioned; remove it a
  # day later (ADR 011). Where versioning is suspended this does nothing.
  rule {
    id     = "expire-old-preview-versions"
    status = "Enabled"

    filter {
      prefix = "public/previews/"
    }

    noncurrent_version_expiration {
      noncurrent_days = 1
    }
  }
}
