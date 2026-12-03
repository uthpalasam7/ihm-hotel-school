# ---- Stage 1: build the app ----
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -q dependency:go-offline
COPY src ./src
RUN mvn -q package -DskipTests

# ---- Stage 2: run the app ----
FROM eclipse-temurin:17-jre
WORKDIR /app
RUN useradd --system --create-home ihm \
    && mkdir -p /app/data/student-photos \
    && chown -R ihm /app
COPY --from=build /app/target/*.jar app.jar
USER ihm
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]