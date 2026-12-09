
pipeline {
    agent any

    options {
        skipDefaultCheckout(true)
        disableConcurrentBuilds()
    }

    environment {
        COMPOSE_PROJECT_NAME = 'smartmart-first-version'
    }

    stages {

        stage('Checkout') {
            steps {
                checkout scm
                echo 'GitHub source code checked out'
            }
        }

        stage('Validate Docker Compose') {
            steps {
                sh 'docker compose config --quiet'
            }
        }

        stage('Check Existing Database') {
            steps {
                sh '''
                    test "$(docker inspect -f '{{.State.Health.Status}}' smartmart-first-version-db-1)" = "healthy"
                '''
                echo 'Existing MySQL database is healthy'
            }
        }

        stage('Build Docker Images') {
            steps {
                sh 'docker compose build backend frontend'
            }
        }

        stage('Deploy to EC2') {
            steps {
                sh 'docker compose up -d --no-build --no-deps backend frontend'
            }
        }

        stage('Verify Deployment') {
            steps {
                sh 'docker compose ps'
            }
        }
    }

    post {
        success {
            echo 'SmartMart CI/CD Pipeline Successful!'
        }

        failure {
            echo 'SmartMart CI/CD Pipeline Failed!'
        }
    }
}

