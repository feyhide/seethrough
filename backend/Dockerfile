FROM golang:1.27-alpine AS build
WORKDIR /src
COPY go.mod ./
COPY go.sum ./
COPY cmd ./cmd
COPY internal ./internal
COPY migrations ./migrations
RUN CGO_ENABLED=0 go build -trimpath -o /out/api ./cmd/api \
	&& CGO_ENABLED=0 go build -trimpath -o /out/migrate ./cmd/migrate \
	&& CGO_ENABLED=0 go build -trimpath -o /out/worker ./cmd/worker

FROM alpine:3.23
RUN apk add --no-cache ca-certificates ffmpeg
RUN addgroup -S app && adduser -S app -G app
WORKDIR /app
COPY --from=build /out/api ./api
COPY --from=build /out/migrate ./migrate
COPY --from=build /out/worker ./worker
COPY --from=build /src/migrations ./migrations
USER app
EXPOSE 8080
ENTRYPOINT ["/app/api"]
