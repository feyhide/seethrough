module seethrough/backend

go 1.27

require github.com/golang-migrate/migrate/v4 v4.20.1

require (
	github.com/aws/aws-sdk-go-v2/config v1.33.24
	github.com/aws/aws-sdk-go-v2/credentials v1.21.6
	github.com/aws/aws-sdk-go-v2/service/s3 v1.117.1
	github.com/go-chi/chi/v5 v5.5.0
	github.com/golang-jwt/jwt/v5 v5.4.0
	github.com/jackc/pgx/v5 v5.13.0
	golang.org/x/crypto v0.59.0
)
